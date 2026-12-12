import type { Dispatch, SetStateAction } from 'react'
import { hapticTap } from '../../lib/haptics'
import {
	ApiError,
	joinSpace,
	sendMessage,
	type ApiMessage,
} from '../../lib/api'
import type { ConcordSession } from '../../lib/auth'
import { isLiveId, newTempId } from '../../lib/mappers'
import type { ChatMessage, FileAsset } from '../../lib/types'
import type { SpacePersonaState } from '../components/SpaceDetailsDrawer'
import { appToast } from '../components/ToastProvider'

type MessagesBySpace = Record<string, ChatMessage[]>
type SendPayload = Parameters<typeof sendMessage>[1]

interface UseMessageSenderOptions {
	session: ConcordSession | null
	activeSpaceId: string
	persona: SpacePersonaState
	replyTo: ChatMessage | null
	setMessagesBySpace: Dispatch<SetStateAction<MessagesBySpace>>
	setFilesBySpace: Dispatch<SetStateAction<Record<string, FileAsset[]>>>
	/** Called once a text message to the active Space has been queued, to clear the composer. */
	onActiveTextQueued: () => void
}

const nowLabel = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/** Posts a message; if the user isn't a member yet, joins the Space once and retries. */
async function postWithJoinRetry(spaceId: string, payload: SendPayload): Promise<ApiMessage> {
	try {
		return await sendMessage(spaceId, payload)
	} catch (err) {
		if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
			await joinSpace(spaceId)
			return sendMessage(spaceId, payload)
		}
		throw err
	}
}

/** Swaps the optimistic message for the server copy, or drops it if the socket already delivered it. */
function settleOptimistic(
	setMessagesBySpace: Dispatch<SetStateAction<MessagesBySpace>>,
	spaceId: string,
	tempId: string,
	created: ApiMessage
) {
	setMessagesBySpace((prev) => {
		const list = prev[spaceId] || []
		const alreadyArrivedViaSocket = list.some((m) => m.id === created.id)
		const next = alreadyArrivedViaSocket
			? list.filter((m) => m.id !== tempId)
			: list.map((m) => (m.id === tempId ? { ...m, id: created.id } : m))
		return { ...prev, [spaceId]: next }
	})
}

const errorMessage = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback)

/** Optimistic sending of text and attachments into a Space. */
export function useMessageSender({
	session,
	activeSpaceId,
	persona,
	replyTo,
	setMessagesBySpace,
	setFilesBySpace,
	onActiveTextQueued,
}: UseMessageSenderOptions) {
	const appendMessage = (spaceId: string, msg: ChatMessage) =>
		setMessagesBySpace((prev) => ({ ...prev, [spaceId]: [...(prev[spaceId] || []), msg] }))

	const canPersist = (spaceId: string) => Boolean(session?.access_token && isLiveId(spaceId))

	const sendTextContent = async (rawText: string, targetSpaceId = activeSpaceId) => {
		const text = rawText.trim()
		if (!text || !targetSpaceId) return

		hapticTap()
		const tempId = newTempId()
		const isActiveSpace = targetSpaceId === activeSpaceId
		const reply = isActiveSpace ? replyTo : null

		appendMessage(targetSpaceId, {
			id: tempId,
			spaceId: targetSpaceId,
			authorId: session?.user.id || 'self',
			authorName: persona.is_anonymous ? 'Anonymous' : persona.title || session?.user.display_name || 'You',
			authorHandle: persona.tag || session?.user.username || 'galediç',
			authorAvatar: session?.user.avatar_url,
			isSelf: true,
			content: text,
			replyTo: reply
				? { id: reply.id, authorName: reply.authorName, excerpt: reply.content.slice(0, 64) }
				: undefined,
			createdAt: nowLabel(),
		})
		if (isActiveSpace) onActiveTextQueued()

		if (!canPersist(targetSpaceId)) return

		try {
			const created = await postWithJoinRetry(targetSpaceId, {
				content: text,
				reply_to_id: reply && isLiveId(reply.id) ? reply.id : undefined,
			})
			settleOptimistic(setMessagesBySpace, targetSpaceId, tempId, created)
		} catch (err) {
			setMessagesBySpace((prev) => ({
				...prev,
				[targetSpaceId]: (prev[targetSpaceId] || []).filter((m) => m.id !== tempId),
			}))
			appToast.error(errorMessage(err, 'Could not send message'))
		}
	}

	const sendAsset = async (asset: FileAsset, caption?: string) => {
		const targetSpaceId = activeSpaceId
		if (!targetSpaceId) return

		setFilesBySpace((prev) => ({ ...prev, [targetSpaceId]: [asset, ...(prev[targetSpaceId] || [])] }))

		const content = caption || ''
		const tempId = newTempId()
		appendMessage(targetSpaceId, {
			id: tempId,
			spaceId: targetSpaceId,
			authorId: session?.user.id || 'self',
			authorName: persona.title || session?.user.display_name || 'You',
			authorHandle: persona.tag || session?.user.username || 'galediç',
			isSelf: true,
			content,
			attachment: asset,
			createdAt: nowLabel(),
		})

		if (!canPersist(targetSpaceId)) return

		const isMedia = asset.kind === 'image' || asset.kind === 'video' || asset.kind === 'audio'
		try {
			const created = await postWithJoinRetry(targetSpaceId, {
				content: content ? `${asset.url}\n${content}` : asset.url,
				type: isMedia ? 'media' : 'file',
			})
			settleOptimistic(setMessagesBySpace, targetSpaceId, tempId, created)
		} catch (err) {
			appToast.error(errorMessage(err, 'Could not send attachment'))
		}
	}

	return { sendTextContent, sendAsset }
}

export type MessageSender = ReturnType<typeof useMessageSender>
