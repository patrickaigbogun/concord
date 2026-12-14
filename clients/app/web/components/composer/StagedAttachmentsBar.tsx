import { hapticTap } from '../../../lib/haptics'
import type { StagedAttachment } from '../attachments/types'

interface StagedAttachmentsBarProps {
	stagedAttachments: StagedAttachment[]
	onRemoveStaged: (id: string) => void
	onClearStaged: () => void
}

export function StagedAttachmentsBar({
	stagedAttachments,
	onRemoveStaged,
	onClearStaged,
}: StagedAttachmentsBarProps) {
	if (stagedAttachments.length === 0) return null

	return (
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
	)
}
