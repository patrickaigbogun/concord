import { useEffect, type RefObject } from 'react'
import { hapticTap } from '../../lib/haptics'
import type { ChatMessage } from '../../lib/types'
import type { StagedAttachment } from './AttachmentTray'
import type { ScheduledMessageItem } from './ChatOverlays'
import { ComposerStatusBanner } from './composer/ComposerStatusBanner'
import { EmojiSuggestBar, useEmojiSuggest } from './composer/EmojiSuggestBar'
import { ComposerSendButton, MediaAttachIcon, StickersIcon, VoiceMicIcon } from './composer/SendIcons'
import { StagedAttachmentsBar } from './composer/StagedAttachmentsBar'
import { VoiceRecorderBar } from './composer/VoiceRecorderBar'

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

export function MessageComposer(props: MessageComposerProps) {
	const {
		spaceName, draft, onDraftChange, replyTo, replyPulse, onCancelReply,
		editingMsg, onCancelEdit, openTray, onToggleMedia, onToggleStickers,
		stagedAttachments, onRemoveStaged, onClearStaged, stagedCount, isSendingStaged,
		scheduledMessages, onOpenSchedule, onCancelScheduled, onSendScheduledNow,
		voiceOpen, voiceUploading, voiceSeconds, voiceLevelBars,
		onStartVoice, onCancelVoice, onStopAndSendVoice,
		onSubmit, onInputFocus, onPaste, inputRef,
	} = props

	const {
		emojiTrigger,
		emojiSuggestions,
		activeEmojiIdx,
		setCursorPos,
		insertEmojiSuggestion,
		handleEmojiKeyDown,
	} = useEmojiSuggest({ draft, disabled: voiceOpen || stagedCount > 1, onDraftChange, inputRef })

	// Auto-expand textarea smoothly up to COMPOSER_MAX_HEIGHT_PX with internal scroll
	useEffect(() => {
		const el = inputRef.current
		if (!el) return
		el.style.height = 'auto'
		const nextHeight = Math.min(el.scrollHeight, COMPOSER_MAX_HEIGHT_PX)
		el.style.height = `${nextHeight}px`
		el.style.overflowY = el.scrollHeight > COMPOSER_MAX_HEIGHT_PX ? 'auto' : 'hidden'
	}, [draft, stagedCount, voiceOpen, inputRef])

	const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
		if (handleEmojiKeyDown(e)) return
		if (e.key === 'Escape') {
			if (editingMsg) { e.preventDefault(); onCancelEdit(); return }
			if (replyTo) { e.preventDefault(); onCancelReply(); return }
		}
		if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
			if (isTouchPrimaryDevice()) return
			e.preventDefault()
			if (draft.trim() || stagedCount > 0) onSubmit()
		}
	}

	const syncCursor = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
		setCursorPos(e.currentTarget.selectionStart ?? e.currentTarget.value.length)
	}

	const placeholder = editingMsg
		? 'Edit message…'
		: stagedCount > 1
			? `${stagedCount} items selected`
			: stagedCount === 1
				? 'Add a caption…'
				: `Message ${spaceName}…`

	return (
		<>
			<ComposerStatusBanner
				scheduledMessages={scheduledMessages}
				onCancelScheduled={onCancelScheduled}
				onSendScheduledNow={onSendScheduledNow}
				editingMsg={editingMsg}
				onCancelEdit={onCancelEdit}
				replyTo={replyTo}
				onCancelReply={onCancelReply}
			/>

			{emojiTrigger && (
				<EmojiSuggestBar
					suggestions={emojiSuggestions}
					activeIdx={activeEmojiIdx}
					hasSlash={emojiTrigger.hasSlash}
					onSelect={insertEmojiSuggestion}
				/>
			)}

			{!voiceOpen && (
				<StagedAttachmentsBar
					stagedAttachments={stagedAttachments}
					onRemoveStaged={onRemoveStaged}
					onClearStaged={onClearStaged}
				/>
			)}

			<form onSubmit={onSubmit} className="pointer-events-auto px-2.5 pt-1 pb-2 bg-transparent shrink-0">
				{voiceOpen ? (
					<VoiceRecorderBar
						voiceUploading={voiceUploading}
						voiceSeconds={voiceSeconds}
						voiceLevelBars={voiceLevelBars}
						onCancelVoice={onCancelVoice}
						onStopAndSendVoice={onStopAndSendVoice}
					/>
				) : (
					<div className="max-w-2xl mx-auto flex items-end gap-1.5 w-full">
						<button
							type="button"
							title="Device gallery, files, and camera"
							aria-label="Open media"
							onClick={() => { hapticTap(); onToggleMedia() }}
							className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
								openTray === 'media'
									? 'bg-[var(--c-accent)] text-[var(--c-coffee-deep)]'
									: 'bg-[var(--c-coffee)] text-[var(--c-ink-body)] hover:bg-[var(--c-coffee-hover)]'
							}`}
						>
							<MediaAttachIcon />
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
								onClick={syncCursor}
								onSelect={syncCursor}
								onKeyUp={syncCursor}
								onKeyDown={handleTextareaKeyDown}
								onChange={(e) => {
									if (openTray !== 'none') onInputFocus()
									onDraftChange(e.target.value)
									setCursorPos(e.target.selectionStart ?? e.target.value.length)
								}}
								placeholder={placeholder}
								style={{ maxHeight: `${COMPOSER_MAX_HEIGHT_PX}px` }}
								className="flex-1 min-w-0 w-full resize-none bg-transparent py-1.5 text-[15px] leading-[1.4] text-[var(--c-ink)] placeholder:text-[var(--c-ink-muted)] focus:outline-none disabled:opacity-75"
							/>
							<button
								type="button"
								title="Stickers & GIFs"
								aria-label="Open Stickers and GIFs"
								onClick={() => { hapticTap(); onToggleStickers() }}
								className={`w-8 h-8 mb-0.5 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
									openTray === 'stickers'
										? 'bg-[var(--c-accent)] text-[var(--c-coffee-deep)]'
										: 'text-[var(--c-ink-muted)] hover:text-[var(--c-ink)] hover:bg-white/10'
								}`}
							>
								<StickersIcon />
							</button>
						</div>

						<ComposerSendButton
							disabled={(!draft.trim() && stagedCount === 0) || isSendingStaged}
							isEditing={Boolean(editingMsg)}
							hasDraft={Boolean(draft.trim())}
							stagedCount={stagedCount}
							onOpenSchedule={onOpenSchedule}
						/>

						<button
							type="button"
							aria-label="Record voice note"
							title="Record voice note"
							onClick={onStartVoice}
							className="w-10 h-10 rounded-full bg-[var(--c-coffee)] text-[var(--c-ink-body)] hover:bg-[var(--c-surface-1)] hover:text-[var(--c-ink)] flex items-center justify-center transition cursor-pointer shrink-0"
						>
							<VoiceMicIcon />
						</button>
					</div>
				)}
			</form>
		</>
	)
}
