import { useEffect, useState } from 'react'
import type { ScheduledMessageItem } from '../components/ChatOverlays'
import { appToast } from '../components/ToastProvider'

const STORAGE_KEY = 'concord_scheduled_messages_v1'
const DUE_CHECK_INTERVAL_MS = 5000

function readStored(): ScheduledMessageItem[] {
	if (typeof window === 'undefined') return []
	try {
		const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]')
		return Array.isArray(parsed) ? parsed : []
	} catch {
		return []
	}
}

/** Messages queued to send later; persisted locally and dispatched while the app is open. */
export function useScheduledMessages(sendText: (content: string, spaceId: string) => Promise<void>) {
	const [scheduledMessages, setScheduledMessages] = useState<ScheduledMessageItem[]>(readStored)
	const [scheduleOpen, setScheduleOpen] = useState(false)

	useEffect(() => {
		try {
			window.localStorage.setItem(STORAGE_KEY, JSON.stringify(scheduledMessages))
		} catch {
			// storage quota exceeded; the queue stays in memory for this session
		}
	}, [scheduledMessages])

	useEffect(() => {
		if (scheduledMessages.length === 0) return
		const dispatchDue = () => {
			const now = Date.now()
			const due = scheduledMessages.filter((item) => item.sendAt <= now)
			if (due.length === 0) return
			setScheduledMessages((prev) => prev.filter((item) => item.sendAt > now))
			for (const item of due) void sendText(item.content, item.spaceId)
			appToast.success(due.length === 1 ? 'Scheduled message sent' : `${due.length} scheduled messages sent`)
		}
		dispatchDue()
		const timer = setInterval(dispatchDue, DUE_CHECK_INTERVAL_MS)
		return () => clearInterval(timer)
	}, [scheduledMessages])

	const schedule = (spaceId: string, content: string, sendAt: number) => {
		const item: ScheduledMessageItem = { id: `sched-${Date.now()}`, spaceId, content, sendAt }
		setScheduledMessages((prev) => [...prev, item].sort((a, b) => a.sendAt - b.sendAt))
		setScheduleOpen(false)
		appToast.success(
			`Scheduled for ${new Date(sendAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
		)
	}

	const cancelScheduled = (id: string) => {
		setScheduledMessages((prev) => prev.filter((s) => s.id !== id))
		appToast.success('Scheduled message canceled')
	}

	const sendScheduledNow = (item: ScheduledMessageItem) => {
		setScheduledMessages((prev) => prev.filter((s) => s.id !== item.id))
		void sendText(item.content, item.spaceId)
	}

	return { scheduledMessages, scheduleOpen, setScheduleOpen, schedule, cancelScheduled, sendScheduledNow }
}

export type ScheduledMessages = ReturnType<typeof useScheduledMessages>
