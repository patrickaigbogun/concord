import { useCallback, useEffect, useSyncExternalStore } from 'react'
import {
	createEncryptedSpaceGroup,
	decryptSpaceMessage,
	e2eeStatus,
	encryptSpaceMessage,
	getSpaceSafetyCode,
	initE2eeVault,
	isE2eeAvailable,
	replenishKeyPackages,
	syncPendingWelcomes,
	type E2eeDecryptedMessage,
	type E2eeEncryptedMessage,
	type E2eeInitResult,
	type E2eeSpaceGroupInfo,
	type E2eeVaultStatus,
	type ReplenishKeyPackagesResult,
	type SyncPendingWelcomesResult,
} from '../../lib/e2ee'

export const UNABLE_TO_DECRYPT_PLACEHOLDER =
	'[Encrypted message — unable to decrypt on this device]'

const VAULT_STORE_FILE = 'concord-e2ee-vault.json'
const KEY_PACKAGE_TARGET = 20

export interface E2eeUserRef {
	id: string
}

export interface UseE2eeSessionOptions {
	currentUser?: E2eeUserRef | null
	isDemo?: boolean
}

export interface DecryptableMessage {
	id?: string
	isEncrypted?: boolean
	mlsKind?: 'application' | 'commit' | string
	content?: string
	text?: string
}

export interface E2eeSessionSnapshot {
	e2eeReady: boolean
	ciphersuite: string | null
	fingerprint: string | null
}

export interface E2eeSessionApi extends E2eeSessionSnapshot {
	ensureSpaceEncrypted: (spaceId: string) => Promise<void>
	encryptOutgoing: (spaceId: string, plaintext: string) => Promise<E2eeEncryptedMessage>
	decryptIncoming: (spaceId: string, msg: DecryptableMessage) => Promise<string | null>
}

/**
 * Runtime response shapes returned by the native Rust vault commands.
 * Accommodates both the Rust snake_case fields (`ciphersuite`, `fingerprint`, `kind`)
 * and the TS wrapper fields (`cipher_suite`, `plaintext`).
 */
type RuntimeStatus = E2eeVaultStatus & {
	ciphersuite?: string | null
	fingerprint?: string | null
}

type RuntimeInitResult = E2eeInitResult & {
	ciphersuite?: string | null
	fingerprint?: string | null
}

type RuntimeDecryptResult = Omit<E2eeDecryptedMessage, 'plaintext'> & {
	kind?: string
	plaintext?: string | null
}

export interface E2eeControllerDeps {
	isE2eeAvailable: () => boolean
	e2eeStatus: () => Promise<RuntimeStatus>
	initE2eeVault: (userId: string, passphrase: string) => Promise<RuntimeInitResult>
	replenishKeyPackages: (targetCount?: number) => Promise<ReplenishKeyPackagesResult>
	syncPendingWelcomes: () => Promise<SyncPendingWelcomesResult>
	createEncryptedSpaceGroup: (spaceId: string) => Promise<E2eeSpaceGroupInfo>
	getSpaceSafetyCode: (spaceId: string) => Promise<unknown>
	encryptSpaceMessage: (spaceId: string, plaintext: string) => Promise<E2eeEncryptedMessage>
	decryptSpaceMessage: (
		spaceId: string,
		ciphertextB64: string,
		msgId?: string,
	) => Promise<RuntimeDecryptResult>
	getOrCreateVaultPassphrase: (userId: string) => Promise<string>
}

function generateRandomPassphrase(): string {
	const bytes = new Uint8Array(32)
	crypto.getRandomValues(bytes)
	return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Loads or generates a device-bound 256-bit random vault secret persisted in
 * Tauri's app-private plugin-store under `vault_key_<userId>`, keeping
 * Argon2id + SQLCipher encryption active with seamless unlock.
 */
export async function getOrCreateVaultPassphrase(userId: string): Promise<string> {
	const storeKey = `vault_key_${userId}`
	const { load } = await import('@tauri-apps/plugin-store')
	const store = await load(VAULT_STORE_FILE)
	const existing = await store.get<string>(storeKey)
	if (typeof existing === 'string' && existing.length > 0) {
		return existing
	}
	const generated = generateRandomPassphrase()
	await store.set(storeKey, generated)
	await store.save()
	return generated
}

const defaultDeps: E2eeControllerDeps = {
	isE2eeAvailable,
	e2eeStatus,
	initE2eeVault,
	replenishKeyPackages,
	syncPendingWelcomes,
	createEncryptedSpaceGroup,
	getSpaceSafetyCode,
	encryptSpaceMessage,
	decryptSpaceMessage,
	getOrCreateVaultPassphrase,
}

export function createE2eeController(overrides?: Partial<E2eeControllerDeps>) {
	const deps: E2eeControllerDeps = { ...defaultDeps, ...overrides }

	let snapshot: E2eeSessionSnapshot = {
		e2eeReady: false,
		ciphersuite: null,
		fingerprint: null,
	}

	const listeners = new Set<() => void>()
	let bootedUserId: string | null = null
	let bootPromise: Promise<void> | null = null

	const ensuredSpaces = new Set<string>()
	const ensuringSpaces = new Map<string, Promise<void>>()

	// In-memory plaintext cache prevents OpenMLS CannotDecryptOwnMessage /
	// DuplicateMessage errors when echoing our own sent messages or reloading history.
	const plaintextByCiphertext = new Map<string, string>()
	const plaintextByMsgId = new Map<string, string>()

	const emit = (next: E2eeSessionSnapshot) => {
		if (
			snapshot.e2eeReady === next.e2eeReady &&
			snapshot.ciphersuite === next.ciphersuite &&
			snapshot.fingerprint === next.fingerprint
		) {
			return
		}
		snapshot = next
		for (const listener of listeners) listener()
	}

	const subscribe = (listener: () => void) => {
		listeners.add(listener)
		return () => {
			listeners.delete(listener)
		}
	}

	const getSnapshot = () => snapshot

	const reset = () => {
		bootedUserId = null
		bootPromise = null
		ensuredSpaces.clear()
		ensuringSpaces.clear()
		plaintextByCiphertext.clear()
		plaintextByMsgId.clear()
		emit({ e2eeReady: false, ciphersuite: null, fingerprint: null })
	}

	const boot = async (userId: string): Promise<void> => {
		if (!deps.isE2eeAvailable() || !userId) return
		if (bootedUserId === userId && snapshot.e2eeReady) return
		if (bootedUserId === userId && bootPromise) return bootPromise

		if (bootedUserId && bootedUserId !== userId) {
			ensuredSpaces.clear()
			ensuringSpaces.clear()
			plaintextByCiphertext.clear()
			plaintextByMsgId.clear()
		}

		bootedUserId = userId
		const run = (async () => {
			try {
				const status = await deps.e2eeStatus()
				let ciphersuite = status.ciphersuite ?? status.cipher_suite ?? null
				let fingerprint = status.fingerprint ?? null

				const alreadyUnlockedForUser =
					status.unlocked && (!status.user_id || status.user_id === userId)

				if (!alreadyUnlockedForUser) {
					const passphrase = await deps.getOrCreateVaultPassphrase(userId)
					const initRes = await deps.initE2eeVault(userId, passphrase)
					ciphersuite = initRes.ciphersuite ?? initRes.cipher_suite ?? ciphersuite
					fingerprint = initRes.fingerprint ?? fingerprint
				}

				if (bootedUserId !== userId) return

				// Replenish key packages in the background without blocking vault readiness
				void deps.replenishKeyPackages(KEY_PACKAGE_TARGET).catch(() => {})

				// Join any pending encrypted Spaces before marking ready
				try {
					const synced = await deps.syncPendingWelcomes()
					for (const joinedId of synced.joinedSpaceIds) {
						ensuredSpaces.add(joinedId)
					}
				} catch {
					// Transient network failure should not prevent local E2EE usage
				}

				if (bootedUserId !== userId) return

				emit({
					e2eeReady: true,
					ciphersuite,
					fingerprint,
				})
			} catch {
				if (bootedUserId === userId) {
					emit({ e2eeReady: false, ciphersuite: null, fingerprint: null })
				}
			}
		})().finally(() => {
			if (bootPromise === run) {
				bootPromise = null
			}
		})

		bootPromise = run
		return run
	}

	const ensureSpaceEncrypted = async (spaceId: string): Promise<void> => {
		if (!deps.isE2eeAvailable() || !spaceId) return
		if (ensuredSpaces.has(spaceId)) return

		const inflight = ensuringSpaces.get(spaceId)
		if (inflight) return inflight

		const task = (async () => {
			// Check if local MLS group already exists in the unlocked SQLCipher vault
			try {
				await deps.getSpaceSafetyCode(spaceId)
				ensuredSpaces.add(spaceId)
				return
			} catch {
				// Group not present locally yet
			}

			// First check if a Welcome for this Space is waiting on the server
			try {
				const synced = await deps.syncPendingWelcomes()
				for (const joinedId of synced.joinedSpaceIds) {
					ensuredSpaces.add(joinedId)
				}
				if (ensuredSpaces.has(spaceId)) return
			} catch {
				// Proceed to create group if welcome sync fails
			}

			// Still absent locally -> create a fresh PQ-MLS group for this Space
			await deps.createEncryptedSpaceGroup(spaceId)
			ensuredSpaces.add(spaceId)
		})().finally(() => {
			ensuringSpaces.delete(spaceId)
		})

		ensuringSpaces.set(spaceId, task)
		return task
	}

	const encryptOutgoing = async (
		spaceId: string,
		plaintext: string,
	): Promise<E2eeEncryptedMessage> => {
		await ensureSpaceEncrypted(spaceId)
		const encrypted = await deps.encryptSpaceMessage(spaceId, plaintext)
		if (encrypted.ciphertext_b64) {
			plaintextByCiphertext.set(encrypted.ciphertext_b64, plaintext)
		}
		return {
			...encrypted,
			mls_kind: 'application',
		}
	}

	const decryptIncoming = async (
		spaceId: string,
		msg: DecryptableMessage,
	): Promise<string | null> => {
		const raw = msg.content ?? msg.text ?? ''
		if (!msg.isEncrypted) {
			return msg.mlsKind === 'commit' ? null : raw
		}

		if (!deps.isE2eeAvailable()) {
			return msg.mlsKind === 'commit' ? null : UNABLE_TO_DECRYPT_PLACEHOLDER
		}

		if (msg.id && plaintextByMsgId.has(msg.id)) {
			return plaintextByMsgId.get(msg.id) as string
		}
		if (raw && plaintextByCiphertext.has(raw)) {
			const cached = plaintextByCiphertext.get(raw) as string
			if (msg.id) plaintextByMsgId.set(msg.id, cached)
			return cached
		}

		try {
			const res = await deps.decryptSpaceMessage(spaceId, raw, msg.id)
			const kind = res.kind ?? (msg.mlsKind === 'commit' ? 'commit' : 'application')
			if (kind === 'commit' || kind === 'proposal') {
				return null
			}
			if (kind === 'application' && typeof res.plaintext === 'string') {
				if (raw) plaintextByCiphertext.set(raw, res.plaintext)
				if (msg.id) plaintextByMsgId.set(msg.id, res.plaintext)
				return res.plaintext
			}
			return msg.mlsKind === 'commit' ? null : UNABLE_TO_DECRYPT_PLACEHOLDER
		} catch {
			if (msg.mlsKind === 'commit') return null
			return UNABLE_TO_DECRYPT_PLACEHOLDER
		}
	}

	return {
		subscribe,
		getSnapshot,
		boot,
		reset,
		ensureSpaceEncrypted,
		encryptOutgoing,
		decryptIncoming,
	}
}

const sharedController = createE2eeController()

export function resetSharedE2eeSession(): void {
	sharedController.reset()
}

/**
 * Manages the native Post-Quantum MLS E2EE vault lifecycle and exposes
 * space encryption/decryption primitives. Shares a single vault session
 * across workspace, sender, and realtime hooks so boot runs once per user.
 */
export function useE2eeSession({
	currentUser,
	isDemo = false,
}: UseE2eeSessionOptions): E2eeSessionApi {
	const state = useSyncExternalStore(
		sharedController.subscribe,
		sharedController.getSnapshot,
		sharedController.getSnapshot,
	)

	const userId = currentUser?.id

	useEffect(() => {
		if (!isE2eeAvailable() || isDemo || !userId) return
		void sharedController.boot(userId)
	}, [userId, isDemo])

	const ensureSpaceEncrypted = useCallback(
		(spaceId: string) => sharedController.ensureSpaceEncrypted(spaceId),
		[],
	)

	const encryptOutgoing = useCallback(
		(spaceId: string, plaintext: string) => sharedController.encryptOutgoing(spaceId, plaintext),
		[],
	)

	const decryptIncoming = useCallback(
		(spaceId: string, msg: DecryptableMessage) => sharedController.decryptIncoming(spaceId, msg),
		[],
	)

	return {
		e2eeReady: state.e2eeReady,
		ciphersuite: state.ciphersuite,
		fingerprint: state.fingerprint,
		ensureSpaceEncrypted,
		encryptOutgoing,
		decryptIncoming,
	}
}
