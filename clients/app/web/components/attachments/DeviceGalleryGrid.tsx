import type { DeviceGalleryItem, StagedAttachment } from './types'

interface DeviceGalleryGridProps {
	galleryItems: DeviceGalleryItem[]
	stagedAttachments: StagedAttachment[]
	onToggleItem: (item: DeviceGalleryItem) => void
	onOpenPicker: () => void
}

export function DeviceGalleryGrid({
	galleryItems,
	stagedAttachments,
	onToggleItem,
	onOpenPicker,
}: DeviceGalleryGridProps) {
	const getSelectionIndex = (id: string) => stagedAttachments.findIndex((s) => s.id === id)

	return (
		<div className="h-full flex flex-col">
			{galleryItems.length > 0 ? (
				<div className="grid grid-cols-3 gap-1.5 pb-2">
					{galleryItems.map((item) => {
						const selIdx = getSelectionIndex(item.id)
						const isSelected = selIdx >= 0
						return (
							<button
								key={item.id}
								type="button"
								onClick={() => onToggleItem(item)}
								className="aspect-square rounded-xl overflow-hidden bg-[var(--c-bg)] relative group cursor-pointer"
							>
								{item.kind === 'video' ? (
									<>
										<video src={item.previewUrl} muted playsInline className="w-full h-full object-cover" />
										<span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-lg bg-black/70 text-[var(--c-ink)] flex items-center justify-center">
											<svg className="w-3 h-3 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
												<path d="M6 4l15 8-15 8V4z" />
											</svg>
										</span>
									</>
								) : (
									<img
										src={item.previewUrl}
										alt={item.file.name}
										className={`w-full h-full object-cover transition duration-200 ${
											isSelected ? 'scale-95 brightness-75' : 'group-hover:scale-105'
										}`}
									/>
								)}
								{isSelected && (
									<span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[var(--c-accent)] text-[var(--c-bg)] text-[12px] font-bold flex items-center justify-center shadow">
										{selIdx + 1}
									</span>
								)}
							</button>
						)
					})}
					<button
						type="button"
						onClick={onOpenPicker}
						className="aspect-square rounded-xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] flex flex-col items-center justify-center gap-1.5 text-[var(--c-ink)] cursor-pointer transition"
					>
						<svg className="w-6 h-6 text-[var(--c-accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
							<line x1="12" y1="5" x2="12" y2="19" />
							<line x1="5" y1="12" x2="19" y2="12" />
						</svg>
						<span className="text-[12px] font-semibold">More</span>
					</button>
				</div>
			) : (
				<button
					type="button"
					onClick={onOpenPicker}
					className="flex-1 min-h-[140px] w-full rounded-2xl bg-[var(--c-bg)] hover:bg-[var(--c-surface-2)] flex flex-col items-center justify-center gap-2.5 p-6 text-center transition cursor-pointer"
				>
					<span className="w-12 h-12 rounded-2xl bg-[var(--c-surface-2)] text-[var(--c-accent)] flex items-center justify-center">
						<svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
							<rect x="3" y="3" width="18" height="18" rx="3" />
							<circle cx="8.5" cy="8.5" r="1.5" />
							<path d="M21 15l-5-5L5 21" />
						</svg>
					</span>
					<div className="space-y-0.5">
						<div className="text-[15px] font-semibold text-[var(--c-ink)]">Open Device Gallery</div>
						<div className="text-[13px] text-[var(--c-ink-muted)]">
							Pick one or multiple photos &amp; videos
						</div>
					</div>
				</button>
			)}
		</div>
	)
}

interface AttachmentQuickActionsProps {
	onPickGallery: () => void
	onPickFile: () => void
	onPickCamera: () => void
}

export function AttachmentQuickActions({
	onPickGallery,
	onPickFile,
	onPickCamera,
}: AttachmentQuickActionsProps) {
	return (
		<div className="px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[var(--c-bg)] grid grid-cols-3 gap-3 shrink-0">
			<button
				type="button"
				onClick={onPickGallery}
				className="flex flex-col items-center gap-1.5 cursor-pointer group"
			>
				<span className="w-11 h-11 rounded-2xl bg-[var(--c-surface-2)] group-hover:bg-[var(--c-surface-3)] text-[var(--c-ink)] flex items-center justify-center transition">
					<svg className="w-5 h-5 text-[var(--c-accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
						<rect x="3" y="3" width="18" height="18" rx="3" />
						<circle cx="8.5" cy="8.5" r="1.5" />
						<path d="M21 15l-5-5L5 21" />
					</svg>
				</span>
				<span className="text-[12px] font-medium text-[var(--c-ink-body)]/85">Gallery</span>
			</button>

			<button
				type="button"
				onClick={onPickFile}
				className="flex flex-col items-center gap-1.5 cursor-pointer group"
			>
				<span className="w-11 h-11 rounded-2xl bg-[var(--c-surface-2)] group-hover:bg-[var(--c-surface-3)] text-[var(--c-ink)] flex items-center justify-center transition">
					<svg className="w-5 h-5 text-[var(--c-accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
						<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
						<polyline points="14 2 14 8 20 8" />
					</svg>
				</span>
				<span className="text-[12px] font-medium text-[var(--c-ink-body)]/85">File</span>
			</button>

			<button
				type="button"
				onClick={onPickCamera}
				className="flex flex-col items-center gap-1.5 cursor-pointer group"
			>
				<span className="w-11 h-11 rounded-2xl bg-[var(--c-surface-2)] group-hover:bg-[var(--c-surface-3)] text-[var(--c-ink)] flex items-center justify-center transition">
					<svg className="w-5 h-5 text-[var(--c-accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
						<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
						<circle cx="12" cy="13" r="4" />
					</svg>
				</span>
				<span className="text-[12px] font-medium text-[var(--c-ink-body)]/85">Camera</span>
			</button>
		</div>
	)
}
