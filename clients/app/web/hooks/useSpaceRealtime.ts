import { useEffect, useRef } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import type { ApiMessage } from '../../lib/api'
import type { ConcordSession } from '../../lib/auth'
import { decryptSpaceMessage, isE2eeAvailable } from '../../lib/e2ee'
import { isLiveId, mapApiMessage } from '../../lib/mappers'
import { applyMessageUpdated, reconcileIncomingMessage } from '../../lib/messageState'
import { requestNotificationPermission, sendSystemNotification } from '../../lib/notifications'
import { ConcordSocket } from '../../lib/socket'
import type { ChatMessage } from '../../lib/types'
import { useE2eeSession, type E2eeSessionApi } from './useE2eeSession'

type MessagesBySpace = Record<string, ChatMessage[]>

interface UseSpaceRealtimeOptions {
	session: ConcordSession | null
	activeSpaceId: string
	activeSpaceName?: string
	setMessagesBySpace: Dispatch<SetStateAction<MessagesBySpace>>
}

/**
 * Processes an incoming realtime `"mls_commit"` channel event so the local
 * MLS ratchet epoch advances automatically.
 */
export async function handleRealtimeMlsCommit(
	spaceId: string,
	payload: Record<string, unknown> | null | undefined,
	decryptCommit: typeof decryptSpaceMessage = decryptSpaceMessage,
	e2eeAvailable: () => boolean = isE2eeAvailable,
): Promise<boolean> {
	if (!e2eeAvailable() || !payload) return false
	const commitB64 =
		typeof payload.commit_b64 === 'string' && payload.commit_b64.length > 0
			? payload.commit_b64
			: typeof payload.content === 'string' && payload.content.length > 0
				? payload.content
				: ''
	if (!commitB64) return false

	try {
		const msgId = typeof payload.id === 'string' ? payload.id : undefined
		await decryptCommit(spaceId, commitB64, msgId)
		return true
	} catch {
		return false
	}
}

/**
 * Maps and (when encrypted) decrypts an incoming `"message_created"` payload.
 * Returns `null` for internal MLS commit/proposal system frames so they never
 * appear in the visible chat stream.
 */
export async function resolveRealtimeIncomingMessage(
	spaceId: string,
	payload: ApiMessage,
	currentUserId: string | undefined,
	decryptIncoming: E2eeSessionApi['decryptIncoming'],
): Promise<ChatMessage | null> {
	const mapped = mapApiMessage(payload, currentUserId)

	if (mapped.mlsKind === 'commit' || payload.mls_kind === 'commit') {
		if (mapped.isEncrypted) {
			await decryptIncoming(spaceId, mapped).catch(() => null)
		}
		return null
	}

	if (!mapped.isEncrypted) {
		return mapped
	}

	const plaintext = await decryptIncoming(spaceId, mapped)
	if (plaintext === null) {
		return null
	}

	return {
		...mapped,
		content: plaintext,
	}
}

/**
 * Keeps one socket open while signed in and subscribes to the active Space channel,
 * applying live messages, MLS commits, and reactions to local state.
 */
export function useSpaceRealtime({
	session,
	activeSpaceId,
	activeSpaceName,
	setMessagesBySpace,
}: UseSpaceRealtimeOptions) {
	const socketRef = useRef<ConcordSocket | null>(null)
	const isDemo = !session?.access_token || session.user.username?.toLowerCase() === 'demo'
	const e2ee = useE2eeSession({ currentUser: session?.user, isDemo })
	const e2eeRef = useRef(e2ee)
	e2eeRef.current = e2ee

	useEffect(() => {
		if (!session?.access_token) {
			socketRef.current?.disconnect()
			socketRef.current = null
			return
		}

		const socket = new ConcordSocket()
		socketRef.current = socket
		socket.connect()
		void requestNotificationPermission()

		return () => {
			socket.disconnect()
			socketRef.current = null
		}
	}, [session?.access_token])

	useEffect(() => {
		const socket = socketRef.current
		if (!socket || !session?.access_token || !activeSpaceId || !isLiveId(activeSpaceId)) return

		let cancelled = false

		const applyIncoming = (mapped: ChatMessage, replyToId?: string | null) => {
			setMessagesBySpace((prev) => {
				const existing = prev[activeSpaceId] || []
				const next = reconcileIncomingMessage(existing, mapped, {
					replyToId: replyToId ?? undefined,
				})
				if (next === existing) return prev
				return { ...prev, [activeSpaceId]: next }
			})
			if (!mapped.isSelf) {
				void sendSystemNotification({
					title: `${mapped.authorName}${activeSpaceName ? ` · ${activeSpaceName}` : ''}`,
					body: mapped.content || 'Sent an attachment',
					tag: `concord-${activeSpaceId}`,
				})
			}
		}

		const leave = socket.join(`space:${activeSpaceId}`, (event, payload) => {
			if (event === 'mls_commit') {
				void handleRealtimeMlsCommit(activeSpaceId, payload)
				return
			}

			if (event === 'message_created' && payload?.id) {
				const apiMsg = payload as ApiMessage
				if (apiMsg.is_encrypted || apiMsg.mls_kind === 'commit') {
					void resolveRealtimeIncomingMessage(
						activeSpaceId,
						apiMsg,
						session.user.id,
						e2eeRef.current.decryptIncoming,
					).then((resolved) => {
						if (cancelled || !resolved) return
						applyIncoming(resolved, apiMsg.reply_to_id)
					})
					return
				}

				const mapped = mapApiMessage(apiMsg, session.user.id)
				applyIncoming(mapped, apiMsg.reply_to_id)
				return
			}

			if (event === 'message_updated' && payload?.id && typeof payload?.content === 'string') {
				setMessagesBySpace((prev) => {
					const existing = prev[activeSpaceId] || []
					const next = applyMessageUpdated(existing, {
						id: payload.id,
						content: payload.content,
						editedAt: payload.edited_at,
					})
					if (next === existing) return prev
					return { ...prev, [activeSpaceId]: next }
				})
				return
			}

			if (event === 'reaction_added' && payload?.message_id && payload?.emoji) {
				if (payload.user_id && payload.user_id === session.user.id) return
				setMessagesBySpace((prev) => ({
					...prev,
					[activeSpaceId]: (prev[activeSpaceId] || []).map((m) => {
						if (m.id !== payload.message_id) return m
						const list = m.reactions ? [...m.reactions] : []
						const idx = list.findIndex((r) => r.emoji === payload.emoji)
						if (idx >= 0) {
							list[idx] = { ...list[idx], count: list[idx].count + 1 }
						} else {
							list.push({ emoji: payload.emoji, count: 1, reacted: false })
						}
						return { ...m, reactions: list }
					}),
				}))
			}
		})

		return () => {
			cancelled = true
			leave()
		}
	}, [session?.access_token, session?.user.id, activeSpaceId])
}
