import { useEffect, useRef } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import type { ApiMessage } from '../../lib/api'
import type { ConcordSession } from '../../lib/auth'
import { isLiveId, mapApiMessage } from '../../lib/mappers'
import { requestNotificationPermission, sendSystemNotification } from '../../lib/notifications'
import { ConcordSocket } from '../../lib/socket'
import type { ChatMessage } from '../../lib/types'

type MessagesBySpace = Record<string, ChatMessage[]>

interface UseSpaceRealtimeOptions {
	session: ConcordSession | null
	activeSpaceId: string
	activeSpaceName?: string
	setMessagesBySpace: Dispatch<SetStateAction<MessagesBySpace>>
}

/**
 * Keeps one socket open while signed in and subscribes to the active Space channel,
 * applying live messages and reactions to local state.
 */
export function useSpaceRealtime({
	session,
	activeSpaceId,
	activeSpaceName,
	setMessagesBySpace,
}: UseSpaceRealtimeOptions) {
	const socketRef = useRef<ConcordSocket | null>(null)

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

		const leave = socket.join(`space:${activeSpaceId}`, (event, payload) => {
			if (event === 'message_created' && payload?.id) {
				const mapped = mapApiMessage(payload as ApiMessage, session.user.id)
				setMessagesBySpace((prev) => {
					const existing = prev[activeSpaceId] || []
					if (existing.some((m) => m.id === mapped.id)) return prev
					return { ...prev, [activeSpaceId]: [...existing, mapped] }
				})
				if (!mapped.isSelf) {
					void sendSystemNotification({
						title: `${mapped.authorName}${activeSpaceName ? ` · ${activeSpaceName}` : ''}`,
						body: mapped.content || 'Sent an attachment',
						tag: `concord-${activeSpaceId}`,
					})
				}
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

		return leave
	}, [session?.access_token, session?.user.id, activeSpaceId])
}
