import { describe, expect, test } from 'bun:test'
import type { ApiMessage } from '../lib/api'
import { formatReplyExcerpt, mapApiMessage } from '../lib/mappers'

describe('reply preview formatting', () => {
	test('never leaks raw R2 URLs when replying to an image message', () => {
		const parentApi: ApiMessage = {
			id: '11111111-1111-4111-8111-111111111111',
			space_id: '22222222-2222-4222-8222-222222222222',
			author_id: 'user-1',
			author_name: 'Maya',
			content: 'https://r2.concord.dexx.systems/files/550e8400-e29b-41d4-a716-446655440000-photo.webp',
			type: 'media',
			inserted_at: '2026-12-13T20:00:00Z',
		}
		const replyApi: ApiMessage = {
			id: '33333333-3333-4333-8333-333333333333',
			space_id: parentApi.space_id,
			author_id: 'user-2',
			author_name: 'Sam',
			content: 'Love this shot!',
			reply_to_id: parentApi.id,
			inserted_at: '2026-12-13T20:01:00Z',
		}

		const byId = new Map<string, ApiMessage>([
			[parentApi.id, parentApi],
			[replyApi.id, replyApi],
		])

		const mapped = mapApiMessage(replyApi, 'user-2', byId)
		expect(mapped.replyTo).toBeDefined()
		expect(mapped.replyTo?.excerpt).toBe('Photo')
		expect(mapped.replyTo?.excerpt).not.toContain('r2.concord.dexx.systems')
		expect(mapped.replyTo?.excerpt).not.toContain('https://')
	})

	test('formats video, voice note, GIF, and document reply quotes cleanly', () => {
		expect(
			formatReplyExcerpt({
				id: '1',
				space_id: 's',
				content: 'https://r2.concord.dexx.systems/files/clip.mp4',
				type: 'media',
			})
		).toBe('Video')

		expect(
			formatReplyExcerpt({
				id: '2',
				space_id: 's',
				content: 'https://r2.concord.dexx.systems/files/voice-note.opus',
				type: 'media',
			})
		).toBe('Voice note')

		expect(
			formatReplyExcerpt({
				id: '3',
				space_id: 's',
				content: 'https://media.tenor.com/abc123/happy.gif',
				type: 'media',
			})
		).toBe('GIF')

		const docExcerpt = formatReplyExcerpt({
			id: '4',
			space_id: 's',
			content: 'https://r2.concord.dexx.systems/files/550e8400-e29b-41d4-a716-446655440000-quarterly-plan.pdf',
			type: 'file',
		})
		expect(docExcerpt).toBe('Document · quarterly-plan.pdf')
		expect(docExcerpt).not.toContain('https://')
	})

	test('includes caption alongside media label without leaking URL', () => {
		const excerpt = formatReplyExcerpt({
			id: '5',
			space_id: 's',
			content: 'https://r2.concord.dexx.systems/files/sunset.jpg\nGolden hour from the roof',
			type: 'media',
		})
		expect(excerpt).toBe('Photo · Golden hour from the roof')
		expect(excerpt).not.toContain('r2.concord.dexx.systems')
	})

	test('maps edited_at from API payload onto ChatMessage.editedAt', () => {
		const apiMsg = {
			id: '44444444-4444-4444-8444-444444444444',
			space_id: '22222222-2222-4222-8222-222222222222',
			author_id: 'user-1',
			content: 'Edited text',
			edited_at: '2026-12-13T20:10:00Z',
			inserted_at: '2026-12-13T20:00:00Z',
		} as ApiMessage

		const mapped = mapApiMessage(apiMsg, 'user-1')
		expect(mapped.editedAt).toBeTruthy()
	})
})
