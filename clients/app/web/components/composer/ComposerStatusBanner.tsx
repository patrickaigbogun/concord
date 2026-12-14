import { useState } from 'react'
import { hapticTap } from '../../../lib/haptics'
import { formatReplyExcerpt } from '../../../lib/mappers'
import type { ChatMessage } from '../../../lib/types'
import type { ScheduledMessageItem } from '../ChatOverlays'

interface ComposerStatusBannerProps {
	scheduledMessages: ScheduledMessageItem[]
	onCancelScheduled: (id: string) => void
	onSendScheduledNow: (item: ScheduledMessageItem) => void
	editingMsg: ChatMessage | null
	onCancelEdit: () => void
	replyTo: ChatMessage | null
	onCancelReply: () => void
}

export function ComposerStatusBanner({
	scheduledMessages,
	onCancelScheduled,
	onSendScheduledNow,
	editingMsg,
	onCancelEdit,
	replyTo,
	onCancelReply,
}: ComposerStatusBannerProps) {
	const [showScheduledList, setShowScheduledList] = useState(false)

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
		</>
	)
}
