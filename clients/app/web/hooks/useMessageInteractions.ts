import { useEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { hapticMenu, hapticReply, hapticTap } from '../../lib/haptics'
import type { ChatMessage } from '../../lib/types'
import { appToast } from '../components/ToastProvider'

const LONG_PRESS_MS = 420
const LONG_PRESS_MOVE_TOLERANCE = 10
const TAP_MOVE_TOLERANCE = 12
const DOUBLE_TAP_MS = 320
const REPLY_PULSE_MS = 700
const HIGHLIGHT_MS = 1400
const MENU_WIDTH = 228
const MENU_HEIGHT = 340

interface UseMessageInteractionsOptions {
	activeSpaceId: string
	setMessagesBySpace: Dispatch<SetStateAction<Record<string, ChatMessage[]>>>
	inputRef: React.RefObject<HTMLTextAreaElement | null>
	/** Runs when a reply or edit starts so the composer can collapse trays. */
	onReplyStart: () => void
	/** Sets the composer draft when beginning or cancelling an edit. */
	onSetDraft: (value: string) => void
}

function clearTimer(ref: React.MutableRefObject<ReturnType<typeof setTimeout> | null>) {
	if (ref.current) {
		clearTimeout(ref.current)
		ref.current = null
	}
}

/**
 * Everything a user can do to an existing message: reply, copy, keep, select, delete,
 * forward, inspect, and the long-press / double-tap touch gestures that trigger them.
 */
export function useMessageInteractions({
	activeSpaceId,
	setMessagesBySpace,
	inputRef,
	onReplyStart,
	onSetDraft,
}: UseMessageInteractionsOptions) {
	const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
	const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null)
	const [replyPulse, setReplyPulse] = useState(false)
	const [contextMenu, setContextMenu] = useState<{ msg: ChatMessage; x: number; y: number } | null>(null)
	const [infoMsg, setInfoMsg] = useState<ChatMessage | null>(null)
	const [forwardMsg, setForwardMsg] = useState<ChatMessage | null>(null)
	const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null)
	const [selectionMode, setSelectionMode] = useState(false)
	const [selectedMsgIds, setSelectedMsgIds] = useState<Set<string>>(() => new Set())
	const [keptMsgIds, setKeptMsgIds] = useState<Set<string>>(() => new Set())

	const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	const longPressOriginRef = useRef<{ x: number; y: number } | null>(null)
	const longPressTriggeredRef = useRef(false)
	const lastTapRef = useRef<{ msgId: string; time: number } | null>(null)
	const replyPulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

	useEffect(() => {
		setContextMenu(null)
		setInfoMsg(null)
		setSelectionMode(false)
		setSelectedMsgIds(new Set())
		setReplyTo(null)
		setEditingMsg(null)
	}, [activeSpaceId])

	useEffect(
		() => () => {
			clearTimer(longPressTimerRef)
			clearTimer(replyPulseTimerRef)
		},
		[]
	)

	const scrollToMessage = (targetId: string) => {
		const el = document.getElementById(`msg-${targetId}`)
		if (!el) return
		hapticTap()
		el.scrollIntoView({ behavior: 'smooth', block: 'center' })
		setHighlightedMsgId(targetId)
		window.setTimeout(() => {
			setHighlightedMsgId((cur) => (cur === targetId ? null : cur))
		}, HIGHLIGHT_MS)
	}

	const openContextMenuAt = (msg: ChatMessage, clientX: number, clientY: number) => {
		const vw = typeof window !== 'undefined' ? window.innerWidth : 390
		const vh = typeof window !== 'undefined' ? window.innerHeight : 844
		const x = Math.max(12, Math.min(clientX - MENU_WIDTH / 2, vw - MENU_WIDTH - 12))
		const y = Math.max(16, Math.min(clientY - 40, vh - MENU_HEIGHT - 16))
		setContextMenu({ msg, x, y })
	}

	const triggerReply = (msg: ChatMessage) => {
		hapticReply()
		setEditingMsg(null)
		setReplyTo(msg)
		setContextMenu(null)
		onReplyStart()
		setReplyPulse(true)
		clearTimer(replyPulseTimerRef)
		replyPulseTimerRef.current = setTimeout(() => setReplyPulse(false), REPLY_PULSE_MS)
		inputRef.current?.focus()
	}

	const triggerEdit = (msg: ChatMessage) => {
		if (!msg.isSelf || !msg.content) return
		hapticTap()
		setReplyTo(null)
		setEditingMsg(msg)
		setContextMenu(null)
		onReplyStart()
		onSetDraft(msg.content)
		requestAnimationFrame(() => {
			const el = inputRef.current
			if (el) {
				el.focus()
				el.setSelectionRange(el.value.length, el.value.length)
			}
		})
	}

	const cancelEdit = () => {
		setEditingMsg(null)
		onSetDraft('')
	}

	const copyMessage = async (msg: ChatMessage) => {
		const value = msg.content || msg.attachment?.url
		if (!value) return
		hapticTap()
		try {
			await navigator.clipboard.writeText(value)
			appToast.success(msg.content ? 'Copied text' : 'Copied link')
		} catch {
			appToast.error('Could not copy')
		}
		setContextMenu(null)
	}

	const cancelSelection = () => {
		setSelectionMode(false)
		setSelectedMsgIds(new Set())
	}

	const beginSelection = (msgId: string) => {
		setSelectionMode(true)
		setSelectedMsgIds(new Set([msgId]))
		setContextMenu(null)
	}

	const toggleSelect = (id: string) => {
		hapticTap()
		setSelectedMsgIds((prev) => {
			const next = new Set(prev)
			if (next.has(id)) next.delete(id)
			else next.add(id)
			if (next.size === 0) setSelectionMode(false)
			return next
		})
	}

	const toggleKept = (id: string) => {
		hapticTap()
		setKeptMsgIds((prev) => {
			const next = new Set(prev)
			if (next.has(id)) {
				next.delete(id)
				appToast.success('Removed from Kept')
			} else {
				next.add(id)
				appToast.success('Message kept')
			}
			return next
		})
		setContextMenu(null)
	}

	const deleteMessages = (ids: string[]) => {
		if (!activeSpaceId) return
		hapticTap()
		const idSet = new Set(ids)
		setMessagesBySpace((prev) => ({
			...prev,
			[activeSpaceId]: (prev[activeSpaceId] || []).filter((m) => !idSet.has(m.id)),
		}))
		setContextMenu(null)
		setInfoMsg(null)
		cancelSelection()
		appToast.success(ids.length > 1 ? `Deleted ${ids.length} messages` : 'Message deleted')
	}

	const showInfo = (msg: ChatMessage) => {
		setInfoMsg(msg)
		setContextMenu(null)
	}

	const beginForward = (msg: ChatMessage) => {
		setForwardMsg(msg)
		setContextMenu(null)
	}

	// Long-press opens the context menu; a quick double-tap replies.
	const onMessageTouchStart = (msg: ChatMessage, e: React.TouchEvent) => {
		if (selectionMode) return
		const { clientX, clientY } = e.touches[0]
		longPressOriginRef.current = { x: clientX, y: clientY }
		longPressTriggeredRef.current = false
		clearTimer(longPressTimerRef)
		longPressTimerRef.current = setTimeout(() => {
			longPressTriggeredRef.current = true
			hapticMenu()
			openContextMenuAt(msg, clientX, clientY)
		}, LONG_PRESS_MS)
	}

	const onMessageTouchMove = (e: React.TouchEvent) => {
		const origin = longPressOriginRef.current
		if (!origin || !longPressTimerRef.current) return
		const t = e.touches[0]
		if (
			Math.abs(t.clientX - origin.x) > LONG_PRESS_MOVE_TOLERANCE ||
			Math.abs(t.clientY - origin.y) > LONG_PRESS_MOVE_TOLERANCE
		) {
			clearTimer(longPressTimerRef)
		}
	}

	const onMessageTouchEnd = (msg: ChatMessage, e: React.TouchEvent) => {
		clearTimer(longPressTimerRef)
		if (selectionMode) {
			toggleSelect(msg.id)
			return
		}
		const origin = longPressOriginRef.current
		longPressOriginRef.current = null
		if (longPressTriggeredRef.current || !origin) return

		const t = e.changedTouches[0]
		const moved =
			Math.abs(t.clientX - origin.x) > TAP_MOVE_TOLERANCE || Math.abs(t.clientY - origin.y) > TAP_MOVE_TOLERANCE
		if (moved) return

		const now = Date.now()
		const prev = lastTapRef.current
		if (prev && prev.msgId === msg.id && now - prev.time < DOUBLE_TAP_MS) {
			lastTapRef.current = null
			e.preventDefault()
			triggerReply(msg)
		} else {
			lastTapRef.current = { msgId: msg.id, time: now }
		}
	}

	const onMessageTouchCancel = () => clearTimer(longPressTimerRef)

	return {
		replyTo,
		setReplyTo,
		editingMsg,
		setEditingMsg,
		replyPulse,
		contextMenu,
		setContextMenu,
		infoMsg,
		setInfoMsg,
		forwardMsg,
		setForwardMsg,
		highlightedMsgId,
		selectionMode,
		selectedMsgIds,
		keptMsgIds,
		scrollToMessage,
		openContextMenuAt,
		triggerReply,
		triggerEdit,
		cancelEdit,
		copyMessage,
		beginSelection,
		cancelSelection,
		toggleSelect,
		toggleKept,
		deleteMessages,
		showInfo,
		beginForward,
		onMessageTouchStart,
		onMessageTouchMove,
		onMessageTouchEnd,
		onMessageTouchCancel,
	}
}

export type MessageInteractions = ReturnType<typeof useMessageInteractions>
