import type { RefObject } from 'react'
import { hapticTap } from '../../lib/haptics'
import { formatVoiceSeconds } from '../../lib/useVoiceRecorder'
import type { ChatMessage } from '../../lib/types'

interface MessageComposerProps {
	spaceName: string
	draft: string
	onDraftChange: (value: string) => void
	replyTo: ChatMessage | null
	replyPulse: boolean
	onCancelReply: () => void
	openTray: 'none' | 'media' | 'stickers'
	onToggleTray: (tray: 'media' | 'stickers') => void
	stagedCount: number
	isSendingStaged: boolean
	voiceOpen: boolean
	voiceUploading: boolean
	voiceSeconds: number
	voiceLevelBars: number[]
	onStartVoice: () => void
	onCancelVoice: () => void
	onStopAndSendVoice: () => void
	onSubmit: (e: React.FormEvent) => void
	onInputFocus: () => void
	inputRef: RefObject<HTMLInputElement | null>
}

export function MessageComposer({
	spaceName,
	draft,
	onDraftChange,
	replyTo,
	replyPulse,
	onCancelReply,
	openTray,
	onToggleTray,
	stagedCount,
	isSendingStaged,
	voiceOpen,
	voiceUploading,
	voiceSeconds,
	voiceLevelBars,
	onStartVoice,
	onCancelVoice,
	onStopAndSendVoice,
	onSubmit,
	onInputFocus,
	inputRef,
}: MessageComposerProps) {
	return (
		<>
			{/* Reply Highlight Banner */}
			{replyTo && (
				<div className="pointer-events-auto mx-2.5 mb-1.5 rounded-2xl px-4 py-2 bg-[#26211c]/95 backdrop-blur-md border-l-4 border-[#cedb9c] flex items-center justify-between text-[14px] text-[#e5ebcd] shadow-lg">
					<div className="truncate">
						Replying to <span className="text-[#edf3d2] font-semibold">{replyTo.authorName}</span>:{' '}
						{replyTo.content}
					</div>
					<button
						type="button"
						aria-label="Cancel reply"
						onClick={onCancelReply}
						className="text-[#9e998c] hover:text-[#edf3d2] ml-3 p-1.5 rounded-full hover:bg-white/10 cursor-pointer shrink-0"
					>
						<svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
							<path d="M18 6L6 18" />
							<path d="M6 6l12 12" />
						</svg>
					</button>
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
							className="w-10 h-10 rounded-full bg-[#2a241f] text-[#e5ebcd] hover:bg-red-500/20 hover:text-red-300 disabled:opacity-50 flex items-center justify-center transition cursor-pointer shrink-0"
						>
							<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
								<path d="M18 6L6 18" />
								<path d="M6 6l12 12" />
							</svg>
						</button>

						<div className="flex-1 min-w-0 h-10 rounded-full bg-[#2a241f] px-3 flex items-center gap-2.5">
							<span className="w-2.5 h-2.5 rounded-full bg-red-400 animate-pulse shrink-0" />
							<span className="text-[13px] font-mono font-semibold text-[#eef7c8] tabular-nums shrink-0">
								{voiceUploading ? 'Sending…' : formatVoiceSeconds(voiceSeconds)}
							</span>
							<div className="flex-1 min-w-0 flex items-center justify-between gap-[2px] h-6 overflow-hidden">
								{voiceLevelBars.map((height, idx) => (
									<span
										key={idx}
										className="flex-1 rounded-full bg-[#cedb9c]/85 transition-[height] duration-75"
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
							className="w-10 h-10 rounded-full bg-[#0d1c16] text-[#eef7c8] hover:bg-[#0a120f] disabled:opacity-50 flex items-center justify-center transition cursor-pointer shrink-0"
						>
							<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
								<path d="M12 19l7-7 3 3-7 7-3-3z" />
								<path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
								<path d="M2 2l7.586 7.586" />
								<circle cx="11" cy="11" r="1.5" fill="currentColor" stroke="none" />
							</svg>
						</button>
					</div>
				) : (
					<div className="max-w-2xl mx-auto flex items-center gap-1.5 w-full">
						<button
							type="button"
							title="Device gallery, files, and camera"
							aria-label="Open media drawer"
							onClick={() => {
								hapticTap()
								onToggleTray('media')
							}}
							className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
								openTray === 'media'
									? 'bg-[#cedb9c] text-[#1d1916]'
									: 'bg-[#2a241f] text-[#e5ebcd] hover:bg-[#352e27]'
							}`}
						>
							<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
								<path d="M7.5 17H6a4 4 0 0 1-.4-7.98A5.5 5.5 0 0 1 16.3 7.5a3.75 3.75 0 0 1 1.7 7.1" />
								<path d="M14.8 11.8l-4.1 4.1a2.1 2.1 0 0 0 3 3l4.6-4.6a3.3 3.3 0 0 0-4.7-4.7l-4.2 4.2" />
							</svg>
						</button>

						<div
							className={`flex-1 min-w-0 flex items-center rounded-full bg-[#2a241f] pl-3.5 pr-1 py-0.5 transition-shadow ${
								replyPulse || replyTo ? 'ring-2 ring-[#cedb9c]' : ''
							}`}
						>
							<input
								ref={inputRef}
								type="text"
								value={stagedCount > 1 ? '' : draft}
								disabled={stagedCount > 1 || isSendingStaged}
								onFocus={onInputFocus}
								onChange={(e) => onDraftChange(e.target.value)}
								placeholder={
									stagedCount > 1
										? `${stagedCount} items selected`
										: stagedCount === 1
											? 'Add a caption…'
											: `Message ${spaceName}…`
								}
								className="flex-1 min-w-0 w-full bg-transparent py-2 text-[15px] text-[#edf3d2] placeholder:text-[#8f897c] focus:outline-none disabled:opacity-75"
							/>
							<button
								type="button"
								title="Stickers & GIFs"
								aria-label="Open Stickers and GIFs"
								onClick={() => {
									hapticTap()
									onToggleTray('stickers')
								}}
								className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
									openTray === 'stickers'
										? 'bg-[#cedb9c] text-[#1d1916]'
										: 'text-[#9e998c] hover:text-[#edf3d2] hover:bg-white/10'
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
							aria-label="Send message"
							title="Send"
							className="w-10 h-10 rounded-full bg-[#cedb9c] text-[#1d1916] hover:bg-[#dce7b0] disabled:bg-[#2a241f] disabled:text-[#6e695e] flex items-center justify-center transition cursor-pointer shrink-0"
						>
							<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
								<path d="M12 19l7-7 3 3-7 7-3-3z" />
								<path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
								<path d="M2 2l7.586 7.586" />
								<circle cx="11" cy="11" r="1.5" fill="currentColor" stroke="none" />
							</svg>
						</button>

						<button
							type="button"
							aria-label="Record voice note"
							title="Record voice note"
							onClick={onStartVoice}
							className="w-10 h-10 rounded-full bg-[#2a241f] text-[#e5ebcd] hover:bg-[#0d1c16] hover:text-[#eef7c8] flex items-center justify-center transition cursor-pointer shrink-0"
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
