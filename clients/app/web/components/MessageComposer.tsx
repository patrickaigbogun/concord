import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { extractEmojiTrigger, searchEmojis, type EmojiEntry } from '../../lib/emoji'
import { hapticMenu, hapticTap } from '../../lib/haptics'
import { formatReplyExcerpt } from '../../lib/mappers'
import { formatVoiceSeconds } from '../../lib/useVoiceRecorder'
import type { ChatMessage } from '../../lib/types'
import type { StagedAttachment } from './AttachmentTray'
import type { ScheduledMessageItem } from './ChatOverlays'
import { NotoEmoji } from './EmojiText'

const COMPOSER_MAX_HEIGHT_PX = 160

function isTouchPrimaryDevice(): boolean {
	if (typeof window === 'undefined') return false
	if (window.matchMedia?.('(pointer: coarse)').matches) return true
	return 'ontouchstart' in window && window.innerWidth < 1024
}

interface MessageComposerProps {
	spaceName: string
	draft: string
	onDraftChange: (value: string) => void
	replyTo: ChatMessage | null
	replyPulse: boolean
	onCancelReply: () => void
	editingMsg: ChatMessage | null
	onCancelEdit: () => void
	openTray: 'none' | 'media' | 'stickers'
	onToggleMedia: () => void
	onToggleStickers: () => void
	stagedAttachments: StagedAttachment[]
	onRemoveStaged: (id: string) => void
	onClearStaged: () => void
	stagedCount: number
	isSendingStaged: boolean
	scheduledMessages: ScheduledMessageItem[]
	onOpenSchedule: () => void
	onCancelScheduled: (id: string) => void
	onSendScheduledNow: (item: ScheduledMessageItem) => void
	voiceOpen: boolean
	voiceUploading: boolean
	voiceSeconds: number
	voiceLevelBars: number[]
	onStartVoice: () => void
	onCancelVoice: () => void
	onStopAndSendVoice: () => void
	onSubmit: (e?: React.FormEvent) => void
	onInputFocus: () => void
	onPaste?: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void
	inputRef: RefObject<HTMLTextAreaElement | null>
}

export function MessageComposer({
	spaceName,
	draft,
	onDraftChange,
	replyTo,
	replyPulse,
	onCancelReply,
	editingMsg,
	onCancelEdit,
	openTray,
	onToggleMedia,
	onToggleStickers,
	stagedAttachments,
	onRemoveStaged,
	onClearStaged,
	stagedCount,
	isSendingStaged,
	scheduledMessages,
	onOpenSchedule,
	onCancelScheduled,
	onSendScheduledNow,
	voiceOpen,
	voiceUploading,
	voiceSeconds,
	voiceLevelBars,
	onStartVoice,
	onCancelVoice,
	onStopAndSendVoice,
	onSubmit,
	onInputFocus,
	onPaste,
	inputRef,
}: MessageComposerProps) {
	const [showScheduledList, setShowScheduledList] = useState(false)
	const [cursorPos, setCursorPos] = useState(0)
	const [activeEmojiIdx, setActiveEmojiIdx] = useState(0)
	const [dismissedTriggerKey, setDismissedTriggerKey] = useState<string | null>(null)
	const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	const holdFiredRef = useRef(false)

	const clearHold = () => {
		if (holdTimerRef.current) {
			clearTimeout(holdTimerRef.current)
			holdTimerRef.current = null
		}
	}

	const emojiTrigger = useMemo(() => {
		if (voiceOpen || stagedCount > 1) return null
		return extractEmojiTrigger(draft, cursorPos)
	}, [draft, cursorPos, voiceOpen, stagedCount])

	const triggerKey = emojiTrigger ? `${emojiTrigger.start}:${emojiTrigger.query}` : null
	const emojiSuggestions = useMemo(() => {
		if (!emojiTrigger || (triggerKey && dismissedTriggerKey === triggerKey)) return []
		return searchEmojis(emojiTrigger.query, 10)
	}, [emojiTrigger, triggerKey, dismissedTriggerKey])

	useEffect(() => {
		setActiveEmojiIdx(0)
		if (!emojiTrigger) setDismissedTriggerKey(null)
	}, [triggerKey, emojiTrigger])

	// Auto-expand textarea smoothly up to COMPOSER_MAX_HEIGHT_PX with internal scroll
	useEffect(() => {
		const el = inputRef.current
		if (!el) return
		el.style.height = 'auto'
		const nextHeight = Math.min(el.scrollHeight, COMPOSER_MAX_HEIGHT_PX)
		el.style.height = `${nextHeight}px`
		el.style.overflowY = el.scrollHeight > COMPOSER_MAX_HEIGHT_PX ? 'auto' : 'hidden'
	}, [draft, stagedCount, voiceOpen, inputRef])

	const insertEmojiSuggestion = (entry: EmojiEntry) => {
		if (!emojiTrigger) return
		hapticTap()
		const before = draft.slice(0, emojiTrigger.start)
		const after = draft.slice(emojiTrigger.end)
		const spacer = after.startsWith(' ') ? '' : ' '
		const nextDraft = `${before}${entry.emoji}${spacer}${after}`
		const nextCaret = before.length + entry.emoji.length + spacer.length
		onDraftChange(nextDraft)
		setCursorPos(nextCaret)
		setDismissedTriggerKey(null)
		requestAnimationFrame(() => {
			const el = inputRef.current
			if (el) {
				el.focus()
				el.setSelectionRange(nextCaret, nextCaret)
			}
		})
	}

	return (
		<>
			{/* Scheduled Messages Bar */}
			{scheduledMessages.length > 0 && (
				<div className="pointer-events-auto mx-2.5 mb-1.5 rounded-2xl bg-[var(--c-chrome)]/95 backdrop-blur-md px-3.5 py-2 shadow-lg space-y-2">
					<button
						type="button"
						onClick={() => {
							hapticTap()
							setShowScheduledList((v) => !v)
						}}
						className="w-full flex items-center justify-between text-[13px] font-semibold text-[var(--c-accent)] cursor-pointer"
					>
						<span className="inline-flex items-center gap-2">
							<svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
								<circle cx="12" cy="12" r="9" />
								<polyline points="12 7 12 12 15 15" />
							</svg>
							{scheduledMessages.length} scheduled {scheduledMessages.length === 1 ? 'message' : 'messages'}
						</span>
						<span className="text-[12px] text-[var(--c-ink-muted)]">{showScheduledList ? 'Hide' : 'View'}</span>
					</button>

					{showScheduledList && (
						<div className="space-y-1.5 max-h-40 overflow-y-auto no-scrollbar">
							{scheduledMessages.map((item) => (
								<div
									key={item.id}
									className="rounded-xl bg-[var(--c-surface-2)] px-3 py-2 flex items-center justify-between gap-2"
								>
									<div className="min-w-0">
										<div className="text-[13px] font-medium text-[var(--c-ink)] truncate">{item.content}</div>
										<div className="text-[11px] text-[var(--c-ink-muted)]">
											{new Date(item.sendAt).toLocaleString([], {
												month: 'short',
												day: 'numeric',
												hour: '2-digit',
												minute: '2-digit',
											})}
										</div>
									</div>
									<div className="flex items-center gap-1.5 shrink-0">
										<button
											type="button"
											onClick={() => onSendScheduledNow(item)}
											className="px-2.5 py-1 rounded-lg bg-[var(--c-accent)] text-[var(--c-bg)] text-[11px] font-bold cursor-pointer"
										>
											Send now
										</button>
										<button
											type="button"
											onClick={() => onCancelScheduled(item.id)}
											className="px-2 py-1 rounded-lg bg-black/30 text-[var(--c-ink-muted)] hover:text-red-300 text-[11px] font-semibold cursor-pointer"
										>
											Cancel
										</button>
									</div>
								</div>
							))}
						</div>
					)}
				</div>
			)}

			{/* Editing Message Banner */}
			{editingMsg && (
				<div className="pointer-events-auto mx-2.5 mb-1.5 rounded-2xl px-4 py-2 bg-[var(--c-coffee)]/95 backdrop-blur-md border-l-4 border-[var(--c-accent)] flex items-center justify-between text-[14px] text-[var(--c-ink-body)] shadow-lg">
					<div className="min-w-0 flex flex-col">
						<span className="text-[12px] font-bold text-[var(--c-accent)] leading-tight">
							Editing message
						</span>
						<span className="truncate text-[13px] text-[var(--c-ink-muted)]">
							{editingMsg.content}
						</span>
					</div>
					<button
						type="button"
						aria-label="Cancel edit"
						onClick={onCancelEdit}
						className="text-[var(--c-ink-muted)] hover:text-[var(--c-ink)] ml-3 p-1.5 rounded-full hover:bg-white/10 cursor-pointer shrink-0"
					>
						<svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
							<path d="M18 6L6 18" />
							<path d="M6 6l12 12" />
						</svg>
					</button>
				</div>
			)}

			{/* Reply Highlight Banner */}
			{replyTo && !editingMsg && (
				<div className="pointer-events-auto mx-2.5 mb-1.5 rounded-2xl px-4 py-2 bg-[var(--c-coffee)]/95 backdrop-blur-md border-l-4 border-[var(--c-accent)] flex items-center justify-between text-[14px] text-[var(--c-ink-body)] shadow-lg">
					<div className="truncate">
						Replying to <span className="text-[var(--c-ink)] font-semibold">{replyTo.authorName}</span>:{' '}
						{formatReplyExcerpt(replyTo)}
					</div>
					<button
						type="button"
						aria-label="Cancel reply"
						onClick={onCancelReply}
						className="text-[var(--c-ink-muted)] hover:text-[var(--c-ink)] ml-3 p-1.5 rounded-full hover:bg-white/10 cursor-pointer shrink-0"
					>
						<svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
							<path d="M18 6L6 18" />
							<path d="M6 6l12 12" />
						</svg>
					</button>
				</div>
			)}

			{/* Floating Emoji Autosuggestion Bar (:water / :/water) */}
			{emojiSuggestions.length > 0 && emojiTrigger && (
				<div
					role="listbox"
					aria-label="Emoji suggestions"
					className="pointer-events-auto mx-2.5 mb-1.5 rounded-2xl bg-[var(--c-chrome)]/95 backdrop-blur-md px-2 py-2 shadow-2xl"
				>
					<div className="max-w-2xl mx-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar">
						{emojiSuggestions.map((entry, idx) => {
							const active = idx === activeEmojiIdx
							return (
								<button
									key={entry.shortcode}
									type="button"
									role="option"
									aria-selected={active}
									onMouseDown={(e) => {
										e.preventDefault()
										insertEmojiSuggestion(entry)
									}}
									className={`shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-xl transition-colors cursor-pointer ${
										active
											? 'bg-[var(--c-surface-2)] text-[var(--c-ink)]'
											: 'bg-transparent text-[var(--c-accent)]/75 hover:bg-[var(--c-surface-1)] hover:text-[var(--c-ink)]'
									}`}
								>
									<NotoEmoji emoji={entry.emoji} size={24} animated={active} />
									<span className="text-[13px] font-medium whitespace-nowrap">
										{emojiTrigger.hasSlash ? `:/${entry.shortcode}` : `:${entry.shortcode}`}
									</span>
								</button>
							)
						})}
					</div>
				</div>
			)}

			{/* Staged Media Preview Row Above Composer Input */}
			{stagedAttachments.length > 0 && !voiceOpen && (
				<div
					data-no-pane-swipe="true"
					className="pointer-events-auto mx-2.5 mb-1.5 rounded-2xl bg-[var(--c-chrome)]/95 backdrop-blur-md px-2.5 py-2 shadow-xl"
				>
					<div className="max-w-2xl mx-auto flex items-center gap-2">
						<div className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto no-scrollbar">
							{stagedAttachments.map((item) => (
								<div
									key={item.id}
									className="relative shrink-0 w-16 h-16 rounded-xl overflow-hidden bg-[var(--c-bg)]"
								>
									{item.kind === 'image' ? (
										<img
											src={item.previewUrl}
											alt={item.file.name}
											className="w-full h-full object-cover"
										/>
									) : item.kind === 'video' ? (
										<div className="w-full h-full relative bg-black">
											<video
												src={item.previewUrl}
												muted
												playsInline
												className="w-full h-full object-cover"
											/>
											<span className="absolute bottom-1 left-1 w-5 h-5 rounded-md bg-black/70 text-[var(--c-ink)] flex items-center justify-center">
												<svg className="w-2.5 h-2.5 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
													<path d="M6 4l15 8-15 8V4z" />
												</svg>
											</span>
										</div>
									) : (
										<div className="w-full h-full bg-[var(--c-coffee)] p-1.5 flex flex-col justify-between">
											<span className="text-[10px] font-bold text-[var(--c-accent)]">
												{item.isPdf ? 'PDF' : 'FILE'}
											</span>
											<span className="text-[10px] text-[var(--c-ink)] leading-tight line-clamp-2 break-all">
												{item.file.name}
											</span>
										</div>
									)}
									<button
										type="button"
										aria-label={`Remove ${item.file.name}`}
										onClick={() => {
											hapticTap()
											onRemoveStaged(item.id)
										}}
										className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-[var(--c-ink)] hover:bg-black flex items-center justify-center cursor-pointer"
									>
										<svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
											<path d="M18 6L6 18" />
											<path d="M6 6l12 12" />
										</svg>
									</button>
								</div>
							))}
						</div>
						{stagedAttachments.length > 1 && (
							<button
								type="button"
								onClick={() => {
									hapticTap()
									onClearStaged()
								}}
								className="shrink-0 px-2.5 py-1.5 rounded-xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[11px] font-semibold text-[var(--c-ink-muted)] hover:text-[var(--c-ink)] cursor-pointer"
							>
								Clear
							</button>
						)}
					</div>
				</div>
			)}

			{/* Message Composer & Inline Voice Note Recorder */}
			<form onSubmit={onSubmit} className="pointer-events-auto px-2.5 pt-1 pb-2 bg-transparent shrink-0">
				{voiceOpen ? (
					<div className="max-w-2xl mx-auto flex items-center gap-1.5 w-full">
						<button
							type="button"
							onClick={onCancelVoice}
							disabled={voiceUploading}
							aria-label="Cancel voice recording"
							title="Cancel recording"
							className="w-10 h-10 rounded-full bg-[var(--c-coffee)] text-[var(--c-ink-body)] hover:bg-red-500/20 hover:text-red-300 disabled:opacity-50 flex items-center justify-center transition cursor-pointer shrink-0"
						>
							<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
								<path d="M18 6L6 18" />
								<path d="M6 6l12 12" />
							</svg>
						</button>

						<div className="flex-1 min-w-0 h-10 rounded-full bg-[var(--c-coffee)] px-3 flex items-center gap-2.5">
							<span className="w-2.5 h-2.5 rounded-full bg-red-400 animate-pulse shrink-0" />
							<span className="text-[13px] font-mono font-semibold text-[var(--c-ink)] tabular-nums shrink-0">
								{voiceUploading ? 'Sending…' : formatVoiceSeconds(voiceSeconds)}
							</span>
							<div className="flex-1 min-w-0 flex items-center justify-between gap-[2px] h-6 overflow-hidden">
								{voiceLevelBars.map((height, idx) => (
									<span
										key={idx}
										className="flex-1 rounded-full bg-[var(--c-accent)]/85 transition-[height] duration-75"
										style={{ height: `${Math.max(18, height)}%` }}
									/>
								))}
							</div>
						</div>

						<button
							type="button"
							onClick={onStopAndSendVoice}
							disabled={voiceUploading}
							aria-label="Stop and send voice note"
							title="Stop and send voice note"
							className="w-10 h-10 rounded-full bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] disabled:opacity-50 flex items-center justify-center transition cursor-pointer shrink-0"
						>
							{/* Bespoke Concord Voice Broadcast Send Icon */}
							<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
								<line x1="4" y1="10" x2="4" y2="14" />
								<line x1="8" y1="6.5" x2="8" y2="17.5" />
								<line x1="12" y1="9" x2="12" y2="15" />
								<path d="M15.5 12H21" />
								<path d="M18 8.5L21.5 12L18 15.5" />
							</svg>
						</button>
					</div>
				) : (
					<div className="max-w-2xl mx-auto flex items-end gap-1.5 w-full">
						<button
							type="button"
							title="Device gallery, files, and camera"
							aria-label="Open media"
							onClick={() => {
								hapticTap()
								onToggleMedia()
							}}
							className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
								openTray === 'media'
									? 'bg-[var(--c-accent)] text-[var(--c-coffee-deep)]'
									: 'bg-[var(--c-coffee)] text-[var(--c-ink-body)] hover:bg-[var(--c-coffee-hover)]'
							}`}
						>
							<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
								<path d="M7.5 17H6a4 4 0 0 1-.4-7.98A5.5 5.5 0 0 1 16.3 7.5a3.75 3.75 0 0 1 1.7 7.1" />
								<path d="M14.8 11.8l-4.1 4.1a2.1 2.1 0 0 0 3 3l4.6-4.6a3.3 3.3 0 0 0-4.7-4.7l-4.2 4.2" />
							</svg>
						</button>

						<div
							className={`flex-1 min-w-0 flex items-end rounded-[22px] bg-[var(--c-coffee)] pl-3.5 pr-1 py-1 transition-shadow ${
								replyPulse || replyTo || editingMsg ? 'ring-2 ring-[var(--c-accent)]' : ''
							}`}
						>
							<textarea
								ref={inputRef}
								rows={1}
								value={stagedCount > 1 ? '' : draft}
								disabled={stagedCount > 1 || isSendingStaged}
								onPointerDown={onInputFocus}
								onFocus={onInputFocus}
								onPaste={onPaste}
								onClick={(e) => setCursorPos(e.currentTarget.selectionStart ?? e.currentTarget.value.length)}
								onSelect={(e) => setCursorPos(e.currentTarget.selectionStart ?? e.currentTarget.value.length)}
								onKeyUp={(e) => setCursorPos(e.currentTarget.selectionStart ?? e.currentTarget.value.length)}
								onKeyDown={(e) => {
									if (emojiSuggestions.length > 0) {
										if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
											e.preventDefault()
											setActiveEmojiIdx((i) => (i + 1) % emojiSuggestions.length)
											return
										}
										if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
											e.preventDefault()
											setActiveEmojiIdx((i) => (i - 1 + emojiSuggestions.length) % emojiSuggestions.length)
											return
										}
										if (e.key === 'Tab' || e.key === 'Enter') {
											e.preventDefault()
											const pick = emojiSuggestions[activeEmojiIdx] || emojiSuggestions[0]
											if (pick) insertEmojiSuggestion(pick)
											return
										}
										if (e.key === 'Escape') {
											e.preventDefault()
											if (triggerKey) setDismissedTriggerKey(triggerKey)
											return
										}
									}

									if (e.key === 'Escape') {
										if (editingMsg) {
											e.preventDefault()
											onCancelEdit()
											return
										}
										if (replyTo) {
											e.preventDefault()
											onCancelReply()
											return
										}
									}

									if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
										if (isTouchPrimaryDevice()) {
											// Mobile/touch: Enter inserts newline; Send button sends
											return
										}
										e.preventDefault()
										if (draft.trim() || stagedCount > 0) {
											onSubmit()
										}
									}
								}}
								onChange={(e) => {
									if (openTray !== 'none') onInputFocus()
									onDraftChange(e.target.value)
									setCursorPos(e.target.selectionStart ?? e.target.value.length)
								}}
								placeholder={
									editingMsg
										? 'Edit message…'
										: stagedCount > 1
											? `${stagedCount} items selected`
											: stagedCount === 1
												? 'Add a caption…'
												: `Message ${spaceName}…`
								}
								style={{ maxHeight: `${COMPOSER_MAX_HEIGHT_PX}px` }}
								className="flex-1 min-w-0 w-full resize-none bg-transparent py-1.5 text-[15px] leading-[1.4] text-[var(--c-ink)] placeholder:text-[var(--c-ink-muted)] focus:outline-none disabled:opacity-75"
							/>
							<button
								type="button"
								title="Stickers & GIFs"
								aria-label="Open Stickers and GIFs"
								onClick={() => {
									hapticTap()
									onToggleStickers()
								}}
								className={`w-8 h-8 mb-0.5 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
									openTray === 'stickers'
										? 'bg-[var(--c-accent)] text-[var(--c-coffee-deep)]'
										: 'text-[var(--c-ink-muted)] hover:text-[var(--c-ink)] hover:bg-white/10'
								}`}
							>
								<svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
									<circle cx="12" cy="12" r="9" />
									<path d="M8 14s1.5 2 4 2 4-2 4-2" />
									<line x1="9" y1="9" x2="9.01" y2="9" />
									<line x1="15" y1="9" x2="15.01" y2="9" />
								</svg>
							</button>
						</div>

						<button
							type="submit"
							disabled={(!draft.trim() && stagedCount === 0) || isSendingStaged}
							aria-label={editingMsg ? 'Save edited message' : 'Send message (hold to schedule)'}
							title={editingMsg ? 'Save changes' : 'Send (hold or right-click to schedule)'}
							onContextMenu={(e) => {
								if (editingMsg || !draft.trim()) return
								e.preventDefault()
								hapticMenu()
								onOpenSchedule()
							}}
							onTouchStart={() => {
								if (editingMsg || !draft.trim()) return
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
							{editingMsg ? (
								<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
									<polyline points="20 6 9 17 4 12" />
								</svg>
							) : stagedCount > 0 ? (
								/* Bespoke Concord Media Dispatch Icon (Framed Aperture + Upward Launch Arrow) */
								<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
									<path d="M14 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
									<circle cx="9.5" cy="10.5" r="1.5" fill="currentColor" stroke="none" />
									<path d="M5 18l4.5-4.5 3 2.5 2.5-2.5 4 4.5" />
									<path d="M16 8l5-5" />
									<path d="M17 3h4v4" />
								</svg>
							) : (
								/* Signature Concord Fountain Pen Nib (Text Send) */
								<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
									<path d="M12 19l7-7 3 3-7 7-3-3z" />
									<path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
									<path d="M2 2l7.586 7.586" />
									<circle cx="11" cy="11" r="1.5" fill="currentColor" stroke="none" />
								</svg>
							)}
						</button>

						<button
							type="button"
							aria-label="Record voice note"
							title="Record voice note"
							onClick={onStartVoice}
							className="w-10 h-10 rounded-full bg-[var(--c-coffee)] text-[var(--c-ink-body)] hover:bg-[var(--c-surface-1)] hover:text-[var(--c-ink)] flex items-center justify-center transition cursor-pointer shrink-0"
						>
							<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
								<rect x="9" y="2.5" width="6" height="11" rx="3" />
								<path d="M5 10.5a7 7 0 0 0 14 0" />
								<line x1="12" y1="17.5" x2="12" y2="21.5" />
								<line x1="8.5" y1="21.5" x2="15.5" y2="21.5" />
							</svg>
						</button>
					</div>
				)}
			</form>
		</>
	)
}
