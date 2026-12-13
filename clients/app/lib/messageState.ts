import { formatReplyExcerpt, formatTime } from './mappers'
import type { ChatMessage } from './types'

const OPTIMISTIC_MATCH_WINDOW_MS = 60_000

export function isOptimisticId(id: string): boolean {
	return id.startsWith('tmp-')
}

function matchesOptimisticMessage(optimistic: ChatMessage, incoming: ChatMessage, nowMs: number): boolean {
	if (!isOptimisticId(optimistic.id)) return false

	// Author must match (either same authorId or both self)
	const sameAuthor =
		(optimistic.authorId && incoming.authorId && optimistic.authorId === incoming.authorId) ||
		Boolean(optimistic.isSelf && incoming.isSelf)
	if (!sameAuthor) return false

	// Respect timestamp window when clientSentAt is present
	if (typeof optimistic.clientSentAt === 'number' && nowMs - optimistic.clientSentAt > OPTIMISTIC_MATCH_WINDOW_MS) {
		return false
	}

	// Match attachment URL if either has an attachment
	const optUrl = optimistic.attachment?.url || ''
	const incUrl = incoming.attachment?.url || ''
	if (optUrl || incUrl) {
		return optUrl === incUrl && optimistic.content.trim() === incoming.content.trim()
	}

	return optimistic.content.trim() === incoming.content.trim()
}

function resolveReplyFromExisting(
	existing: ChatMessage[],
	replyToId?: string | null
): ChatMessage['replyTo'] | undefined {
	if (!replyToId) return undefined
	const parent = existing.find((m) => m.id === replyToId)
	if (!parent) return undefined
	return {
		id: parent.id,
		authorName: parent.authorName,
		excerpt: formatReplyExcerpt(parent),
	}
}

/**
 * Reconciles an incoming realtime `message_created` event with the current space message list:
 * - If the server ID already exists, updates in-place (preserving replyTo if missing).
 * - If a matching pending optimistic `tmp-` message exists, replaces it in-place with zero jump/flash.
 * - Otherwise appends the message (resolving `reply_to_id` against existing messages).
 */
export function reconcileIncomingMessage(
	existing: ChatMessage[],
	incoming: ChatMessage,
	options?: { replyToId?: string | null; nowMs?: number }
): ChatMessage[] {
	const nowMs = options?.nowMs ?? Date.now()

	const existingIdx = existing.findIndex((m) => m.id === incoming.id)
	if (existingIdx >= 0) {
		const prev = existing[existingIdx]
		const merged: ChatMessage = {
			...prev,
			...incoming,
			replyTo: incoming.replyTo ?? prev.replyTo ?? resolveReplyFromExisting(existing, options?.replyToId),
		}
		if (
			prev.content === merged.content &&
			prev.editedAt === merged.editedAt &&
			prev.replyTo?.id === merged.replyTo?.id &&
			prev.replyTo?.excerpt === merged.replyTo?.excerpt
		) {
			return existing
		}
		const next = [...existing]
		next[existingIdx] = merged
		return next
	}

	const optimisticIdx = existing.findIndex((m) => matchesOptimisticMessage(m, incoming, nowMs))
	if (optimisticIdx >= 0) {
		const opt = existing[optimisticIdx]
		const next = [...existing]
		next[optimisticIdx] = {
			...incoming,
			replyTo: incoming.replyTo ?? opt.replyTo ?? resolveReplyFromExisting(existing, options?.replyToId),
		}
		return next
	}

	const withReply: ChatMessage = incoming.replyTo
		? incoming
		: {
				...incoming,
				replyTo: resolveReplyFromExisting(existing, options?.replyToId),
			}

	return [...existing, withReply]
}

/**
 * Settles an optimistic `tmp-` message once the HTTP POST response returns.
 * - If the WebSocket already delivered and reconciled the server ID, ensures no duplicate `tmp-` remains.
 * - Otherwise swaps `tempId` for the server ID in-place while preserving optimistic reply metadata.
 */
export function settleOptimisticMessage(
	existing: ChatMessage[],
	tempId: string,
	serverId: string
): ChatMessage[] {
	const hasServerCopy = existing.some((m) => m.id === serverId)
	if (hasServerCopy) {
		const tempCopy = existing.find((m) => m.id === tempId)
		return existing
			.filter((m) => m.id !== tempId)
			.map((m) =>
				m.id === serverId && !m.replyTo && tempCopy?.replyTo
					? { ...m, replyTo: tempCopy.replyTo }
					: m
			)
	}

	return existing.map((m) =>
		m.id === tempId
			? {
					...m,
					id: serverId,
					clientSentAt: undefined,
				}
			: m
	)
}

/**
 * Applies a realtime or local `message_updated` edit to the space message list.
 * Also refreshes any reply quotes that reference the edited message.
 */
export function applyMessageUpdated(
	existing: ChatMessage[],
	update: { id: string; content: string; editedAt?: string | null }
): ChatMessage[] {
	const editedLabel = update.editedAt ? formatTime(update.editedAt) : formatTime()
	let changed = false

	const next = existing.map((m) => {
		if (m.id === update.id) {
			changed = true
			return {
				...m,
				content: update.content,
				editedAt: editedLabel,
			}
		}
		if (m.replyTo && m.replyTo.id === update.id) {
			changed = true
			return {
				...m,
				replyTo: {
					...m.replyTo,
					excerpt: formatReplyExcerpt({ content: update.content }),
				},
			}
		}
		return m
	})

	return changed ? next : existing
}
