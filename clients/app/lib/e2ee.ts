import {
	ackWelcome,
	claimKeyPackage,
	fetchPendingWelcomes,
	getKeyPackageCount,
	publishMlsCommit,
	uploadKeyPackages,
	type ApiMlsWelcomeInput,
} from './api'
import { isTauri } from './config'

const NATIVE_ONLY_ERROR = 'E2EE vault is only available in the Concord native app'
const DEFAULT_MLS_CIPHER_SUITE = 'MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519'

export interface E2eeVaultStatus {
	initialized: boolean
	unlocked: boolean
	user_id?: string | null
	cipher_suite?: string
	group_count?: number
}

export interface E2eeInitResult {
	initialized: boolean
	user_id: string
	identity_key_b64?: string
	cipher_suite?: string
}

export interface E2eeGeneratedKeyPackages {
	packages: string[]
	cipher_suite?: string
}

export interface ReplenishKeyPackagesResult {
	currentCount: number
	generated: number
	uploaded: number
	cipherSuite?: string
}

export interface E2eeSpaceGroupInfo {
	space_id: string
	epoch: number
	cipher_suite?: string
}

export interface E2eeAddMembersOutput {
	commit_b64: string
	welcome_b64?: string
	welcomes?: ApiMlsWelcomeInput[]
	epoch: number
}

export interface AddMembersToEncryptedSpaceResult {
	epoch: number
	addedUserIds: string[]
	commitId?: string
}

export interface SyncPendingWelcomesResult {
	processed: number
	joinedSpaceIds: string[]
	failed: Array<{ welcomeId: string; spaceId: string; error: string }>
}

export interface E2eeEncryptedMessage {
	ciphertext_b64: string
	epoch: number
	mls_kind?: 'application'
}

export interface E2eeDecryptedMessage {
	plaintext: string
	epoch: number
	sender_id?: string
}

export interface E2eeSafetyCode {
	space_id: string
	epoch: number
	fingerprint: string
	formatted_code?: string
}

export interface E2eeSearchHit {
	msg_id: string
	space_id: string
	snippet: string
	plaintext?: string
	timestamp?: number
}

export interface E2eePreparedMedia {
	ciphertext_b64: string
	key_b64: string
	nonce_b64: string
	sha256_b64: string
	mime: string
	size_bytes?: number
}

export interface DecryptEncryptedMediaParams {
	ciphertextB64: string
	keyB64: string
	nonceB64: string
	sha256B64?: string
	mime?: string
}

export interface E2eeDecryptedMedia {
	raw_b64: string
	mime?: string
}

/**
 * Returns true only inside the Concord native Tauri runtime.
 * There are intentionally no JS cryptography fallbacks in the browser.
 */
export function isE2eeAvailable(): boolean {
	return isTauri()
}

function assertE2eeAvailable(): void {
	if (!isTauri()) {
		throw new Error(NATIVE_ONLY_ERROR)
	}
}

async function invokeVault<T>(command: string, args?: Record<string, unknown>): Promise<T> {
	assertE2eeAvailable()
	const { invoke } = await import('@tauri-apps/api/core')
	return invoke<T>(command, args)
}

export async function e2eeStatus(): Promise<E2eeVaultStatus> {
	return invokeVault<E2eeVaultStatus>('e2ee_status')
}

export async function initE2eeVault(userId: string, passphrase: string): Promise<E2eeInitResult> {
	return invokeVault<E2eeInitResult>('e2ee_init_identity', { userId, passphrase })
}

export async function replenishKeyPackages(
	targetCount = 20,
	deviceId?: string,
): Promise<ReplenishKeyPackagesResult> {
	assertE2eeAvailable()

	const { count: currentCount } = await getKeyPackageCount()
	const missing = Math.max(0, targetCount - currentCount)
	if (missing === 0) {
		return { currentCount, generated: 0, uploaded: 0 }
	}

	const raw = await invokeVault<E2eeGeneratedKeyPackages | string[]>(
		'e2ee_generate_key_packages',
		{ count: missing },
	)
	const packages = Array.isArray(raw) ? raw : raw.packages
	const cipherSuite = Array.isArray(raw)
		? DEFAULT_MLS_CIPHER_SUITE
		: raw.cipher_suite || DEFAULT_MLS_CIPHER_SUITE

	if (packages.length === 0) {
		return { currentCount, generated: 0, uploaded: 0, cipherSuite }
	}

	const uploadedResp = await uploadKeyPackages(packages, cipherSuite, deviceId)
	return {
		currentCount,
		generated: packages.length,
		uploaded: uploadedResp.uploaded ?? packages.length,
		cipherSuite,
	}
}

export async function createEncryptedSpaceGroup(spaceId: string): Promise<E2eeSpaceGroupInfo> {
	return invokeVault<E2eeSpaceGroupInfo>('e2ee_create_space_group', { spaceId })
}

export async function addMembersToEncryptedSpace(
	spaceId: string,
	memberUserIds: string[],
): Promise<AddMembersToEncryptedSpaceResult> {
	assertE2eeAvailable()

	if (memberUserIds.length === 0) {
		return { epoch: 0, addedUserIds: [] }
	}

	const claimed = await Promise.all(
		memberUserIds.map(async (userId) => {
			const kp = await claimKeyPackage(userId)
			const keyPackageB64 = kp.key_package_b64 ?? kp.package_b64
			if (!keyPackageB64) {
				throw new Error(`Claimed key package for user ${userId} was empty`)
			}
			return { userId, keyPackageB64 }
		}),
	)

	const keyPackagesB64 = claimed.map((c) => c.keyPackageB64)
	const result = await invokeVault<E2eeAddMembersOutput>('e2ee_add_members_to_space', {
		spaceId,
		keyPackagesB64,
	})

	const welcomes: ApiMlsWelcomeInput[] =
		result.welcomes && result.welcomes.length > 0
			? result.welcomes
			: result.welcome_b64
				? claimed.map((c) => ({
						recipient_id: c.userId,
						welcome_b64: result.welcome_b64 as string,
					}))
				: []

	const published = await publishMlsCommit(spaceId, result.commit_b64, result.epoch, welcomes)

	return {
		epoch: published.epoch ?? result.epoch,
		addedUserIds: claimed.map((c) => c.userId),
		commitId: published.id,
	}
}

export async function syncPendingWelcomes(): Promise<SyncPendingWelcomesResult> {
	assertE2eeAvailable()

	const pending = await fetchPendingWelcomes()
	const joinedSpaceIds: string[] = []
	const failed: Array<{ welcomeId: string; spaceId: string; error: string }> = []

	for (const welcome of pending) {
		try {
			await invokeVault<E2eeSpaceGroupInfo>('e2ee_join_space_from_welcome', {
				spaceId: welcome.space_id,
				welcomeB64: welcome.welcome_b64,
			})
			await ackWelcome(welcome.id)
			joinedSpaceIds.push(welcome.space_id)
		} catch (err) {
			failed.push({
				welcomeId: welcome.id,
				spaceId: welcome.space_id,
				error: err instanceof Error ? err.message : String(err),
			})
		}
	}

	return {
		processed: pending.length,
		joinedSpaceIds,
		failed,
	}
}

export async function encryptSpaceMessage(
	spaceId: string,
	plaintext: string,
): Promise<E2eeEncryptedMessage> {
	return invokeVault<E2eeEncryptedMessage>('e2ee_encrypt_message', { spaceId, plaintext })
}

export async function decryptSpaceMessage(
	spaceId: string,
	ciphertextB64: string,
	msgId?: string,
): Promise<E2eeDecryptedMessage> {
	return invokeVault<E2eeDecryptedMessage>('e2ee_decrypt_message', {
		spaceId,
		ciphertextB64,
		...(msgId !== undefined ? { msgId } : {}),
	})
}

export async function getSpaceSafetyCode(spaceId: string): Promise<E2eeSafetyCode> {
	return invokeVault<E2eeSafetyCode>('e2ee_export_safety_code', { spaceId })
}

export async function searchEncryptedMessages(
	spaceId: string,
	query: string,
	limit = 50,
): Promise<E2eeSearchHit[]> {
	return invokeVault<E2eeSearchHit[]>('e2ee_search_messages', { spaceId, query, limit })
}

export async function prepareEncryptedMedia(
	rawB64: string,
	mime: string,
): Promise<E2eePreparedMedia> {
	return invokeVault<E2eePreparedMedia>('e2ee_prepare_media', { rawB64, mime })
}

export async function decryptEncryptedMedia(
	params: DecryptEncryptedMediaParams,
): Promise<E2eeDecryptedMedia> {
	return invokeVault<E2eeDecryptedMedia>('e2ee_decrypt_media', { ...params })
}

export async function wipeLocalVault(): Promise<void> {
	await invokeVault<void>('e2ee_wipe_vault')
}
