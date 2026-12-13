import { describe, expect, test } from 'bun:test'
import type { ApiMessage } from '../lib/api'
import {
	createE2eeController,
	UNABLE_TO_DECRYPT_PLACEHOLDER,
	type E2eeControllerDeps,
} from '../web/hooks/useE2eeSession'
import { buildOutgoingTextPayload } from '../web/hooks/useMessageSender'
import {
	handleRealtimeMlsCommit,
	resolveRealtimeIncomingMessage,
} from '../web/hooks/useSpaceRealtime'
import { hydrateSpaceMessages } from '../web/hooks/useWorkspaceData'

const PQ_SUITE = 'MLS_128_MLKEM768X25519_AES256GCM_SHA384_Ed25519'

function makeDeps(overrides: Partial<E2eeControllerDeps> = {}): E2eeControllerDeps {
	return {
		isE2eeAvailable: () => true,
		e2eeStatus: async () => ({
			initialized: false,
			unlocked: false,
			user_id: null,
			ciphersuite: PQ_SUITE,
			fingerprint: null,
		}),
		initE2eeVault: async (userId) => ({
			initialized: true,
			user_id: userId,
			ciphersuite: PQ_SUITE,
			fingerprint: 'fp-alice-1234',
		}),
		replenishKeyPackages: async () => ({
			currentCount: 0,
			generated: 20,
			uploaded: 20,
			cipherSuite: PQ_SUITE,
		}),
		syncPendingWelcomes: async () => ({
			processed: 0,
			joinedSpaceIds: [],
			failed: [],
		}),
		createEncryptedSpaceGroup: async (spaceId) => ({
			space_id: spaceId,
			epoch: 0,
			cipher_suite: PQ_SUITE,
		}),
		getSpaceSafetyCode: async () => {
			throw new Error('MLS group not found')
		},
		encryptSpaceMessage: async (_spaceId, plaintext) => ({
			ciphertext_b64: `ct:${Buffer.from(plaintext).toString('base64')}`,
			epoch: 3,
			mls_kind: 'application',
		}),
		decryptSpaceMessage: async (_spaceId, ciphertextB64) => ({
			kind: 'application',
			plaintext: Buffer.from(ciphertextB64.replace(/^ct:/, ''), 'base64').toString('utf8'),
			epoch: 3,
		}),
		getOrCreateVaultPassphrase: async () => 'secret-device-passphrase-256bit',
		...overrides,
	}
}

function makeApiMsg(overrides: Partial<ApiMessage> = {}): ApiMessage {
	return {
		id: 'msg-1',
		space_id: 'space-1',
		author_id: 'user-bob',
		author_name: 'Bob',
		author_handle: 'bob',
		content: 'plain hello',
		inserted_at: '2026-12-13T20:00:00Z',
		...overrides,
	}
}

describe('useE2eeSession controller lifecycle', () => {
	test('stays inactive when native Tauri E2EE is unavailable', async () => {
		let statusCalled = false
		const ctrl = createE2eeController(
			makeDeps({
				isE2eeAvailable: () => false,
				e2eeStatus: async () => {
					statusCalled = true
					return { initialized: false, unlocked: false }
				},
			}),
		)

		await ctrl.boot('user-alice')
		expect(statusCalled).toBe(false)
		expect(ctrl.getSnapshot().e2eeReady).toBe(false)
	})

	test('unlocks vault, replenishes 20 key packages, and syncs welcomes on boot', async () => {
		const calls: string[] = []
		const ctrl = createE2eeController(
			makeDeps({
				getOrCreateVaultPassphrase: async (userId) => {
					calls.push(`passphrase:${userId}`)
					return 'vault-secret-abc'
				},
				initE2eeVault: async (userId, pass) => {
					calls.push(`init:${userId}:${pass}`)
					return {
						initialized: true,
						user_id: userId,
						ciphersuite: PQ_SUITE,
						fingerprint: 'fp-pq-9999',
					}
				},
				replenishKeyPackages: async (count) => {
					calls.push(`replenish:${count}`)
					return { currentCount: 0, generated: 20, uploaded: 20 }
				},
				syncPendingWelcomes: async () => {
					calls.push('syncWelcomes')
					return { processed: 1, joinedSpaceIds: ['space-welcome'], failed: [] }
				},
			}),
		)

		await ctrl.boot('user-alice')

		expect(ctrl.getSnapshot()).toEqual({
			e2eeReady: true,
			ciphersuite: PQ_SUITE,
			fingerprint: 'fp-pq-9999',
		})
		expect(calls).toContain('passphrase:user-alice')
		expect(calls).toContain('init:user-alice:vault-secret-abc')
		expect(calls).toContain('replenish:20')
		expect(calls).toContain('syncWelcomes')
	})

	test('skips initE2eeVault when vault is already unlocked for the same user', async () => {
		let initCalled = false
		const ctrl = createE2eeController(
			makeDeps({
				e2eeStatus: async () => ({
					initialized: true,
					unlocked: true,
					user_id: 'user-alice',
					ciphersuite: PQ_SUITE,
					fingerprint: 'fp-existing',
				}),
				initE2eeVault: async () => {
					initCalled = true
					throw new Error('should not be called')
				},
			}),
		)

		await ctrl.boot('user-alice')
		expect(initCalled).toBe(false)
		expect(ctrl.getSnapshot()).toEqual({
			e2eeReady: true,
			ciphersuite: PQ_SUITE,
			fingerprint: 'fp-existing',
		})
	})

	test('ensureSpaceEncrypted syncs welcomes first and creates group only if still absent', async () => {
		const created: string[] = []
		let welcomesSyncCount = 0
		const ctrl = createE2eeController(
			makeDeps({
				syncPendingWelcomes: async () => {
					welcomesSyncCount += 1
					return {
						processed: 1,
						joinedSpaceIds: ['space-from-welcome'],
						failed: [],
					}
				},
				createEncryptedSpaceGroup: async (spaceId) => {
					created.push(spaceId)
					return { space_id: spaceId, epoch: 0 }
				},
			}),
		)

		await ctrl.ensureSpaceEncrypted('space-from-welcome')
		expect(welcomesSyncCount).toBe(1)
		expect(created).toEqual([])

		await ctrl.ensureSpaceEncrypted('space-brand-new')
		expect(created).toEqual(['space-brand-new'])
	})

	test('encryptOutgoing caches plaintext so echoed self ciphertext resolves without re-decrypting', async () => {
		let decryptCalls = 0
		const ctrl = createE2eeController(
			makeDeps({
				decryptSpaceMessage: async () => {
					decryptCalls += 1
					throw new Error('CannotDecryptOwnMessage')
				},
			}),
		)

		const enc = await ctrl.encryptOutgoing('space-1', 'Secret hello!')
		expect(enc.mls_kind).toBe('application')
		expect(enc.epoch).toBe(3)
		expect(enc.ciphertext_b64).not.toBe('Secret hello!')

		const echoed = await ctrl.decryptIncoming('space-1', {
			id: 'srv-msg-1',
			isEncrypted: true,
			content: enc.ciphertext_b64,
		})
		expect(echoed).toBe('Secret hello!')
		expect(decryptCalls).toBe(0)
	})

	test('decryptIncoming filters MLS commit frames and masks undecryptable pre-join history', async () => {
		const ctrl = createE2eeController(
			makeDeps({
				decryptSpaceMessage: async (_spaceId, ciphertext) => {
					if (ciphertext === 'commit-frame-b64') {
						return { kind: 'commit', plaintext: null, epoch: 4 }
					}
					if (ciphertext === 'pre-join-ciphertext-b64') {
						throw new Error('wrong epoch')
					}
					return { kind: 'application', plaintext: 'Decrypted peer text', epoch: 4 }
				},
			}),
		)

		expect(
			await ctrl.decryptIncoming('space-1', {
				id: 'm-app',
				isEncrypted: true,
				text: 'peer-ct-b64',
			}),
		).toBe('Decrypted peer text')

		expect(
			await ctrl.decryptIncoming('space-1', {
				id: 'm-commit',
				isEncrypted: true,
				text: 'commit-frame-b64',
			}),
		).toBeNull()

		const failed = await ctrl.decryptIncoming('space-1', {
			id: 'm-old',
			isEncrypted: true,
			text: 'pre-join-ciphertext-b64',
		})
		expect(failed).toBe(UNABLE_TO_DECRYPT_PLACEHOLDER)
		expect(failed).not.toContain('pre-join-ciphertext-b64')
	})
})

describe('useMessageSender E2EE wiring', () => {
	test('encrypts outgoing text payload in live native Tauri session', async () => {
		const ctrl = createE2eeController(makeDeps())
		const payload = await buildOutgoingTextPayload({
			spaceId: 'space-1',
			plaintext: 'Meet at 5pm',
			replyToId: 'reply-1',
			e2eeReady: true,
			isDemo: false,
			encryptOutgoing: ctrl.encryptOutgoing,
		})

		expect(payload.is_encrypted).toBe(true)
		expect(payload.mls_epoch).toBe(3)
		expect(payload.mls_kind).toBe('application')
		expect(payload.reply_to_id).toBe('reply-1')
		expect(payload.content).not.toBe('Meet at 5pm')
	})

	test('sends plaintext unchanged in demo mode or when E2EE is not ready', async () => {
		const ctrl = createE2eeController(makeDeps())
		const demoPayload = await buildOutgoingTextPayload({
			spaceId: 'space-1',
			plaintext: 'Demo hello',
			e2eeReady: true,
			isDemo: true,
			encryptOutgoing: ctrl.encryptOutgoing,
		})
		expect(demoPayload).toEqual({ content: 'Demo hello', reply_to_id: undefined })

		const webPayload = await buildOutgoingTextPayload({
			spaceId: 'space-1',
			plaintext: 'Web hello',
			e2eeReady: false,
			isDemo: false,
			encryptOutgoing: ctrl.encryptOutgoing,
		})
		expect(webPayload).toEqual({ content: 'Web hello', reply_to_id: undefined })
	})
})

describe('useSpaceRealtime E2EE wiring', () => {
	test('feeds realtime mls_commit events into decryptSpaceMessage to advance ratchet epoch', async () => {
		const seen: Array<{ spaceId: string; commitB64: string; msgId?: string }> = []
		const ok = await handleRealtimeMlsCommit(
			'space-42',
			{ id: 'commit-99', commit_b64: 'BASE64_COMMIT_BYTES', epoch: 5 },
			async (spaceId, ciphertextB64, msgId) => {
				seen.push({ spaceId, commitB64: ciphertextB64, msgId })
				return { plaintext: '', epoch: 5 }
			},
			() => true,
		)

		expect(ok).toBe(true)
		expect(seen).toEqual([
			{ spaceId: 'space-42', commitB64: 'BASE64_COMMIT_BYTES', msgId: 'commit-99' },
		])
	})

	test('decrypts incoming encrypted message_created and drops mls_kind=commit frames', async () => {
		const ctrl = createE2eeController(makeDeps())

		const appMsg = await resolveRealtimeIncomingMessage(
			'space-1',
			makeApiMsg({
				id: 'srv-enc-1',
				is_encrypted: true,
				mls_epoch: 3,
				mls_kind: 'application',
				content: `ct:${Buffer.from('Hello via PQ-MLS').toString('base64')}`,
			}),
			'user-alice',
			ctrl.decryptIncoming,
		)
		expect(appMsg).not.toBeNull()
		expect(appMsg?.content).toBe('Hello via PQ-MLS')
		expect(appMsg?.isEncrypted).toBe(true)

		const commitMsg = await resolveRealtimeIncomingMessage(
			'space-1',
			makeApiMsg({
				id: 'srv-commit-1',
				is_encrypted: true,
				mls_epoch: 4,
				mls_kind: 'commit',
				content: 'RAW_COMMIT_B64',
			}),
			'user-alice',
			ctrl.decryptIncoming,
		)
		expect(commitMsg).toBeNull()
	})
})

describe('useWorkspaceData historical hydration E2EE wiring', () => {
	test('decrypts encrypted history in order, filters commits, and never leaks ciphertext', async () => {
		const order: string[] = []
		const ctrl = createE2eeController(
			makeDeps({
				decryptSpaceMessage: async (_spaceId, ciphertext, msgId) => {
					order.push(msgId || ciphertext)
					if (ciphertext === 'commit-b64') {
						return { kind: 'commit', plaintext: null, epoch: 2 }
					}
					if (ciphertext === 'undecryptable-b64') {
						throw new Error('pre-join')
					}
					return {
						kind: 'application',
						plaintext: Buffer.from(ciphertext.replace(/^ct:/, ''), 'base64').toString('utf8'),
						epoch: 2,
					}
				},
			}),
		)

		const history: ApiMessage[] = [
			makeApiMsg({ id: 'm1', content: 'Plain welcome' }),
			makeApiMsg({
				id: 'm2-commit',
				is_encrypted: true,
				mls_kind: 'commit',
				mls_epoch: 2,
				content: 'commit-b64',
			}),
			makeApiMsg({
				id: 'm3-app',
				is_encrypted: true,
				mls_kind: 'application',
				mls_epoch: 2,
				content: `ct:${Buffer.from('Post-commit secret').toString('base64')}`,
			}),
			makeApiMsg({
				id: 'm4-old',
				is_encrypted: true,
				mls_kind: 'application',
				mls_epoch: 1,
				content: 'undecryptable-b64',
			}),
		]

		const hydrated = await hydrateSpaceMessages('space-1', history, 'user-alice', ctrl.decryptIncoming)

		expect(order).toEqual(['m2-commit', 'm3-app', 'm4-old'])
		expect(hydrated.map((m) => ({ id: m.id, content: m.content }))).toEqual([
			{ id: 'm1', content: 'Plain welcome' },
			{ id: 'm3-app', content: 'Post-commit secret' },
			{ id: 'm4-old', content: UNABLE_TO_DECRYPT_PLACEHOLDER },
		])
	})
})
