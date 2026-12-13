import type { Dispatch, SetStateAction } from 'react'
import { hapticTap } from '../../lib/haptics'
import {
	ApiError,
	joinSpace,
	sendMessage,
	type ApiMessage,
} from '../../lib/api'
import type { ConcordSession } from '../../lib/auth'
import { formatReplyExcerpt, isLiveId, newTempId } from '../../lib/mappers'
import { editMessage } from '../../lib/messagesApi'
import { applyMessageUpdated, settleOptimisticMessage } from '../../lib/messageState'
import type { ChatMessage, FileAsset } from '../../lib/types'
import type { SpacePersonaState } from '../components/SpaceDetailsDrawer'
import { appToast } from '../components/ToastProvider'
import { useE2eeSession, type E2eeSessionApi } from './useE2eeSession'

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
	setMessagesBySpace((prev) => ({
		...prev,
		[spaceId]: settleOptimisticMessage(prev[spaceId] || [], tempId, created.id),
	}))
}

const errorMessage = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback)

export interface OutgoingTextPayloadOptions {
	spaceId: string
	plaintext: string
	replyToId?: string
	e2eeReady: boolean
	isDemo: boolean
	encryptOutgoing: E2eeSessionApi['encryptOutgoing']
}

/**
 * Builds the API payload for a text message. In live native Tauri sessions
 * with an unlocked E2EE vault, encrypts the plaintext via PQ-MLS and attaches
 * MLS metadata while the caller keeps plaintext in the optimistic local bubble.
 */
export async function buildOutgoingTextPayload({
	spaceId,
	plaintext,
	replyToId,
	e2eeReady,
	isDemo,
	encryptOutgoing,
}: OutgoingTextPayloadOptions): Promise<SendPayload> {
	if (e2eeReady && !isDemo) {
		const encrypted = await encryptOutgoing(spaceId, plaintext)
		return {
			content: encrypted.ciphertext_b64,
			reply_to_id: replyToId,
			is_encrypted: true,
			mls_epoch: encrypted.epoch,
			mls_kind: 'application',
		}
	}

	return {
		content: plaintext,
		reply_to_id: replyToId,
	}
}

/** Optimistic sending and editing of text and attachments into a Space. */
export function useMessageSender({
	session,
	activeSpaceId,
	persona,
	replyTo,
	setMessagesBySpace,
	setFilesBySpace,
	onActiveTextQueued,
}: UseMessageSenderOptions) {
	const isDemo = !session?.access_token || session.user.username?.toLowerCase() === 'demo'
	const e2ee = useE2eeSession({ currentUser: session?.user, isDemo })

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
		const shouldEncrypt = e2ee.e2eeReady && !isDemo && isLiveId(targetSpaceId)

		appendMessage(targetSpaceId, {
			id: tempId,
			spaceId: targetSpaceId,
			authorId: session?.user.id || 'self',
			authorName: persona.is_anonymous ? 'Anonymous' : persona.title || session?.user.display_name || 'You',
			authorHandle: persona.tag || session?.user.username || 'galediç',
			authorAvatar: session?.user.avatar_url,
			isSelf: true,
			content: text,
			...(shouldEncrypt ? { isEncrypted: true } : {}),
			replyTo: reply
				? { id: reply.id, authorName: reply.authorName, excerpt: formatReplyExcerpt(reply) }
				: undefined,
			clientSentAt: Date.now(),
			createdAt: nowLabel(),
		})
		if (isActiveSpace) onActiveTextQueued()

		if (!canPersist(targetSpaceId)) return

		try {
			const payload = await buildOutgoingTextPayload({
				spaceId: targetSpaceId,
				plaintext: text,
				replyToId: reply && isLiveId(reply.id) ? reply.id : undefined,
				e2eeReady: e2ee.e2eeReady,
				isDemo,
				encryptOutgoing: e2ee.encryptOutgoing,
			})
			const created = await postWithJoinRetry(targetSpaceId, payload)
			settleOptimistic(setMessagesBySpace, targetSpaceId, tempId, created)
		} catch (err) {
			setMessagesBySpace((prev) => ({
				...prev,
				[targetSpaceId]: (prev[targetSpaceId] || []).filter((m) => m.id !== tempId),
			}))
			appToast.error(errorMessage(err, 'Could not send message'))
		}
	}

	const editMessageContent = async (target: ChatMessage, rawText: string) => {
		const text = rawText.trim()
		if (!text || text === target.content.trim()) return

		hapticTap()
		const targetSpaceId = target.spaceId || activeSpaceId
		const previousContent = target.content
		const previousEditedAt = target.editedAt

		setMessagesBySpace((prev) => ({
			...prev,
			[targetSpaceId]: applyMessageUpdated(prev[targetSpaceId] || [], {
				id: target.id,
				content: text,
				editedAt: new Date().toISOString(),
			}),
		}))

		if (!canPersist(targetSpaceId) || !isLiveId(target.id)) return

		try {
			const updated = await editMessage(target.id, text)
			setMessagesBySpace((prev) => ({
				...prev,
				[targetSpaceId]: applyMessageUpdated(prev[targetSpaceId] || [], {
					id: updated.id,
					content: updated.content,
					editedAt: updated.edited_at,
				}),
			}))
		} catch (err) {
			setMessagesBySpace((prev) => ({
				...prev,
				[targetSpaceId]: (prev[targetSpaceId] || []).map((m) =>
					m.id === target.id ? { ...m, content: previousContent, editedAt: previousEditedAt } : m
				),
			}))
			appToast.error(errorMessage(err, 'Could not edit message'))
		}
	}

	const sendAsset = async (asset: FileAsset, caption?: string) => {
		const targetSpaceId = activeSpaceId
		if (!targetSpaceId) return

		setFilesBySpace((prev) => ({ ...prev, [targetSpaceId]: [asset, ...(prev[targetSpaceId] || [])] }))

		const content = caption || ''
		const tempId = newTempId()
		const reply = replyTo

		appendMessage(targetSpaceId, {
			id: tempId,
			spaceId: targetSpaceId,
			authorId: session?.user.id || 'self',
			authorName: persona.title || session?.user.display_name || 'You',
			authorHandle: persona.tag || session?.user.username || 'galediç',
			isSelf: true,
			content,
			attachment: asset,
			replyTo: reply
				? { id: reply.id, authorName: reply.authorName, excerpt: formatReplyExcerpt(reply) }
				: undefined,
			clientSentAt: Date.now(),
			createdAt: nowLabel(),
		})
		if (reply) onActiveTextQueued()

		if (!canPersist(targetSpaceId)) return

		const isMedia = asset.kind === 'image' || asset.kind === 'video' || asset.kind === 'audio'
		try {
			const created = await postWithJoinRetry(targetSpaceId, {
				content: content ? `${asset.url}\n${content}` : asset.url,
				type: isMedia ? 'media' : 'file',
				reply_to_id: reply && isLiveId(reply.id) ? reply.id : undefined,
			})
			settleOptimistic(setMessagesBySpace, targetSpaceId, tempId, created)
		} catch (err) {
			appToast.error(errorMessage(err, 'Could not send attachment'))
		}
	}

	return { sendTextContent, editMessageContent, sendAsset }
}

export type MessageSender = ReturnType<typeof useMessageSender>
