import { useRef } from 'react'
import { hapticMenu } from '../../../lib/haptics'

/** Bespoke Concord Voice Broadcast Send Icon */
export function VoiceBroadcastSendIcon() {
	return (
		<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
			<line x1="4" y1="10" x2="4" y2="14" />
			<line x1="8" y1="6.5" x2="8" y2="17.5" />
			<line x1="12" y1="9" x2="12" y2="15" />
			<path d="M15.5 12H21" />
			<path d="M18 8.5L21.5 12L18 15.5" />
		</svg>
	)
}

/** Bespoke Concord Media Dispatch Icon (Framed Aperture + Upward Launch Arrow) */
export function MediaDispatchSendIcon() {
	return (
		<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
			<path d="M14 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
			<circle cx="9.5" cy="10.5" r="1.5" fill="currentColor" stroke="none" />
			<path d="M5 18l4.5-4.5 3 2.5 2.5-2.5 4 4.5" />
			<path d="M16 8l5-5" />
			<path d="M17 3h4v4" />
		</svg>
	)
}

/** Signature Concord Fountain Pen Nib (Text Send) */
export function FountainPenSendIcon() {
	return (
		<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
			<path d="M12 19l7-7 3 3-7 7-3-3z" />
			<path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
			<path d="M2 2l7.586 7.586" />
			<circle cx="11" cy="11" r="1.5" fill="currentColor" stroke="none" />
		</svg>
	)
}

/** Save Edited Message Checkmark Icon */
export function SaveEditIcon() {
	return (
		<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
			<polyline points="20 6 9 17 4 12" />
		</svg>
	)
}

/** Cloud Paperclip Media Attachment Icon */
export function MediaAttachIcon() {
	return (
		<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
			<path d="M7.5 17H6a4 4 0 0 1-.4-7.98A5.5 5.5 0 0 1 16.3 7.5a3.75 3.75 0 0 1 1.7 7.1" />
			<path d="M14.8 11.8l-4.1 4.1a2.1 2.1 0 0 0 3 3l4.6-4.6a3.3 3.3 0 0 0-4.7-4.7l-4.2 4.2" />
		</svg>
	)
}

/** Stickers & GIFs Smile Icon */
export function StickersIcon() {
	return (
		<svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
			<circle cx="12" cy="12" r="9" />
			<path d="M8 14s1.5 2 4 2 4-2 4-2" />
			<line x1="9" y1="9" x2="9.01" y2="9" />
			<line x1="15" y1="9" x2="15.01" y2="9" />
		</svg>
	)
}

/** Voice Note Microphone Icon */
export function VoiceMicIcon() {
	return (
		<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
			<rect x="9" y="2.5" width="6" height="11" rx="3" />
			<path d="M5 10.5a7 7 0 0 0 14 0" />
			<line x1="12" y1="17.5" x2="12" y2="21.5" />
			<line x1="8.5" y1="21.5" x2="15.5" y2="21.5" />
		</svg>
	)
}

interface ComposerSendButtonProps {
	disabled: boolean
	isEditing: boolean
	hasDraft: boolean
	stagedCount: number
	onOpenSchedule: () => void
}

export function ComposerSendButton({
	disabled,
	isEditing,
	hasDraft,
	stagedCount,
	onOpenSchedule,
}: ComposerSendButtonProps) {
	const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	const holdFiredRef = useRef(false)

	const clearHold = () => {
		if (holdTimerRef.current) {
			clearTimeout(holdTimerRef.current)
			holdTimerRef.current = null
		}
	}

	return (
		<button
			type="submit"
			disabled={disabled}
			aria-label={isEditing ? 'Save edited message' : 'Send message (hold to schedule)'}
			title={isEditing ? 'Save changes' : 'Send (hold or right-click to schedule)'}
			onContextMenu={(e) => {
				if (isEditing || !hasDraft) return
				e.preventDefault()
				hapticMenu()
				onOpenSchedule()
			}}
			onTouchStart={() => {
				if (isEditing || !hasDraft) return
				holdFiredRef.current = false
				clearHold()
				holdTimerRef.current = setTimeout(() => {
					holdFiredRef.current = true
					hapticMenu()
					onOpenSchedule()
				}, 450)
			}}
			onTouchEnd={(e) => {
				clearHold()
				if (holdFiredRef.current) {
					e.preventDefault()
					holdFiredRef.current = false
				}
			}}
			onTouchCancel={clearHold}
			className="w-10 h-10 rounded-full bg-[var(--c-accent)] text-[var(--c-coffee-deep)] hover:bg-[var(--c-accent-hover)] disabled:bg-[var(--c-coffee)] disabled:text-[var(--c-ink-dim)] flex items-center justify-center transition cursor-pointer shrink-0"
		>
			{isEditing ? <SaveEditIcon /> : stagedCount > 0 ? <MediaDispatchSendIcon /> : <FountainPenSendIcon />}
		</button>
	)
}
