import { describe, expect, test } from 'bun:test'
import {
	applyMessageUpdated,
	reconcileIncomingMessage,
	settleOptimisticMessage,
} from '../lib/messageState'
import type { ChatMessage } from '../lib/types'

function makeMsg(overrides: Partial<ChatMessage> = {}): ChatMessage {
	return {
		id: 'msg-1',
		spaceId: 'space-1',
		authorId: 'user-1',
		authorName: 'Alice',
		authorHandle: 'alice',
		isSelf: true,
		content: 'Hello world',
		createdAt: '12:00',
		...overrides,
	}
}

describe('optimistic message reconciliation', () => {
	test('replaces optimistic tmp message in-place when WS message_created arrives before HTTP POST settles', () => {
		const now = 1_700_000_000_000
		const existing: ChatMessage[] = [
			makeMsg({ id: 'srv-0', content: 'Earlier message' }),
			makeMsg({
				id: 'tmp-abc',
				content: 'New message',
				replyTo: { id: 'srv-0', authorName: 'Alice', excerpt: 'Earlier message' },
				clientSentAt: now - 500,
			}),
		]

		const wsIncoming = makeMsg({
			id: 'srv-1',
			content: 'New message',
			replyTo: undefined,
		})

		const afterWs = reconcileIncomingMessage(existing, wsIncoming, {
			replyToId: 'srv-0',
			nowMs: now,
		})

		// Zero duplicate messages, replaced in-place at index 1, replyTo preserved
		expect(afterWs).toHaveLength(2)
		expect(afterWs[1].id).toBe('srv-1')
		expect(afterWs[1].replyTo).toEqual({
			id: 'srv-0',
			authorName: 'Alice',
			excerpt: 'Earlier message',
		})

		// Subsequent HTTP POST settle is a no-op with zero flicker or duplication
		const afterHttp = settleOptimisticMessage(afterWs, 'tmp-abc', 'srv-1')
		expect(afterHttp).toHaveLength(2)
		expect(afterHttp[1].id).toBe('srv-1')
	})

	test('handles HTTP POST settling before WS message_created without duplicating', () => {
		const existing: ChatMessage[] = [
			makeMsg({ id: 'tmp-xyz', content: 'Fast HTTP', clientSentAt: Date.now() }),
		]

		const afterHttp = settleOptimisticMessage(existing, 'tmp-xyz', 'srv-42')
		expect(afterHttp).toHaveLength(1)
		expect(afterHttp[0].id).toBe('srv-42')

		const afterWs = reconcileIncomingMessage(afterHttp, makeMsg({ id: 'srv-42', content: 'Fast HTTP' }))
		expect(afterWs).toHaveLength(1)
		expect(afterWs[0].id).toBe('srv-42')
	})

	test('resolves replyTo from existing messages for incoming peer replies', () => {
		const existing: ChatMessage[] = [
			makeMsg({
				id: 'srv-img',
				authorId: 'user-2',
				authorName: 'Bob',
				isSelf: false,
				content: '',
				attachment: {
					id: 'att-1',
					spaceId: 'space-1',
					filename: 'sunset.jpg',
					contentType: 'image/jpeg',
					sizeBytes: 1234,
					url: 'https://r2.concord.dexx.systems/files/sunset.jpg',
					kind: 'image',
					createdAt: '12:00',
				},
			}),
		]

		const incoming = makeMsg({
			id: 'srv-reply',
			authorId: 'user-3',
			authorName: 'Cara',
			isSelf: false,
			content: 'Gorgeous!',
		})

		const next = reconcileIncomingMessage(existing, incoming, { replyToId: 'srv-img' })
		expect(next).toHaveLength(2)
		expect(next[1].replyTo).toEqual({
			id: 'srv-img',
			authorName: 'Bob',
			excerpt: 'Photo',
		})
	})

	test('dedups optimistic media attachment messages by URL', () => {
		const url = 'https://r2.concord.dexx.systems/files/photo-1.webp'
		const existing: ChatMessage[] = [
			makeMsg({
				id: 'tmp-media',
				content: 'Look at this',
				clientSentAt: 10_000,
				attachment: {
					id: 'att-tmp',
					spaceId: 'space-1',
					filename: 'photo-1.webp',
					contentType: 'image/webp',
					sizeBytes: 500,
					url,
					kind: 'image',
					createdAt: '12:00',
				},
			}),
		]

		const wsIncoming = makeMsg({
			id: 'srv-media',
			content: 'Look at this',
			attachment: {
				id: 'att-srv-media',
				spaceId: 'space-1',
				filename: 'photo-1.webp',
				contentType: 'image/*',
				sizeBytes: 0,
				url,
				kind: 'image',
				createdAt: '12:00',
			},
		})

		const next = reconcileIncomingMessage(existing, wsIncoming, { nowMs: 11_000 })
		expect(next).toHaveLength(1)
		expect(next[0].id).toBe('srv-media')
	})
})

describe('message edit state updates', () => {
	test('updates edited message content, sets editedAt, and refreshes reply quotes referencing it', () => {
		const existing: ChatMessage[] = [
			makeMsg({ id: 'srv-1', content: 'Original typo' }),
			makeMsg({
				id: 'srv-2',
				authorId: 'user-2',
				authorName: 'Bob',
				isSelf: false,
				content: 'What did you mean?',
				replyTo: { id: 'srv-1', authorName: 'Alice', excerpt: 'Original typo' },
			}),
		]

		const updated = applyMessageUpdated(existing, {
			id: 'srv-1',
			content: 'Fixed message',
			editedAt: '2026-12-13T20:45:00Z',
		})

		expect(updated[0].content).toBe('Fixed message')
		expect(updated[0].editedAt).toBeTruthy()
		expect(updated[1].replyTo?.excerpt).toBe('Fixed message')
	})

	test('returns original array reference when target message ID is not present', () => {
		const existing: ChatMessage[] = [makeMsg({ id: 'srv-1', content: 'Unchanged' })]
		const updated = applyMessageUpdated(existing, {
			id: 'non-existent',
			content: 'Nope',
		})
		expect(updated).toBe(existing)
	})
})
