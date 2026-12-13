import { useState } from 'react'
import { VideoPlayer } from './VideoPlayer'

export interface StackMediaItem {
	id: string
	url: string
	filename: string
	kind: 'image' | 'video'
}

export function MediaStackCard({
	items,
	isSelf,
}: {
	items: StackMediaItem[]
	senderLabel?: string
	isSelf?: boolean
}) {
	const [viewerIndex, setViewerIndex] = useState<number | null>(null)

	if (items.length === 0) return null

	// Show up to 3 cards fanned: [back-right, back-left, front]
	const visible = items.slice(0, 3)
	const fanTransforms =
		visible.length === 2
			? [
					'translate(-18px, -8px) rotate(-5.5deg) scale(0.95)',
					'translate(6px, 4px) rotate(2deg) scale(1)',
				]
			: [
					'translate(22px, -12px) rotate(5.5deg) scale(0.92)',
					'translate(-22px, -4px) rotate(-4.5deg) scale(0.95)',
					'translate(2px, 6px) rotate(2deg) scale(1)',
				]

	// Render back-to-front so items[0] sits on top as the hero card
	const renderOrder =
		visible.length === 2 ? [visible[1], visible[0]] : [visible[2], visible[1], visible[0]]

	const activeItem = viewerIndex !== null ? items[viewerIndex] : null

	return (
		<>
			<div
				data-no-pane-swipe="true"
				className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
			>
				<button
					type="button"
					onClick={(e) => {
						e.stopPropagation()
						setViewerIndex(0)
					}}
					className="relative w-[225px] sm:w-[250px] h-[275px] sm:h-[305px] my-3 mx-6 cursor-pointer group focus:outline-none"
					aria-label={`Open ${items.length} media items`}
				>
					{/* Floating translucent count circle at the left edge above the stack */}
					<span className="pointer-events-none absolute -left-5 -top-3 z-20 w-9 h-9 rounded-full bg-black/55 backdrop-blur-md text-[var(--c-ink)] text-[13px] font-bold tabular-nums flex items-center justify-center shadow-lg">
						{items.length}
					</span>
					{renderOrder.map((item, idx) => {
						const isFront = idx === renderOrder.length - 1
						return (
							<div
								key={item.id}
								style={{
									transform: fanTransforms[idx],
									zIndex: idx + 1,
								}}
								className={`absolute inset-0 rounded-[22px] overflow-hidden bg-[var(--c-bg)] shadow-[0_14px_34px_rgba(0,0,0,0.68)] transition-transform duration-300 ${
									isFront ? 'group-hover:scale-[1.02]' : ''
								}`}
							>
								{item.kind === 'video' ? (
									<>
										<video
											src={item.url}
											muted
											playsInline
											preload="metadata"
											className="w-full h-full object-cover"
										/>
										{isFront && (
											<div className="absolute inset-0 bg-black/25 flex items-center justify-center">
												<span className="w-12 h-12 rounded-full bg-[var(--c-coffee-deep)]/85 text-[var(--c-accent)] flex items-center justify-center">
													<svg className="w-5 h-5 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
														<path d="M7 5.14v13.72a1 1 0 0 0 1.52.85l11.02-6.86a1 1 0 0 0 0-1.7L8.52 4.29A1 1 0 0 0 7 5.14z" />
													</svg>
												</span>
											</div>
										)}
									</>
								) : (
									<img
										src={item.url}
										alt={item.filename}
										loading="lazy"
										className="w-full h-full object-cover"
									/>
								)}
							</div>
						)
					})}
				</button>
			</div>

			{/* Fullscreen Stack Carousel Viewer */}
			{activeItem && viewerIndex !== null && (
				<div
					data-no-pane-swipe="true"
					onClick={() => setViewerIndex(null)}
					className="fixed inset-0 z-[75] bg-black/92 flex flex-col items-center justify-center p-4"
				>
					<div
						onClick={(e) => e.stopPropagation()}
						className="w-full max-w-2xl flex items-center justify-between mb-3 px-1"
					>
						<span className="text-[13px] font-semibold text-[var(--c-ink-body)] tabular-nums">
							{viewerIndex + 1} / {items.length}
						</span>
						<button
							type="button"
							onClick={() => setViewerIndex(null)}
							className="text-[13px] font-semibold text-[var(--c-ink-muted)] hover:text-[var(--c-ink)] cursor-pointer"
						>
							Done
						</button>
					</div>

					<div
						onClick={(e) => e.stopPropagation()}
						className="relative w-full max-w-2xl flex items-center justify-center"
					>
						{items.length > 1 && (
							<button
								type="button"
								aria-label="Previous"
								onClick={() => setViewerIndex((viewerIndex - 1 + items.length) % items.length)}
								className="absolute left-2 z-10 w-10 h-10 rounded-full bg-[var(--c-coffee-deep)]/85 hover:bg-[var(--c-coffee)] text-[var(--c-ink)] flex items-center justify-center cursor-pointer"
							>
								<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
									<polyline points="15 18 9 12 15 6" />
								</svg>
							</button>
						)}

						{activeItem.kind === 'video' ? (
							<VideoPlayer
								key={activeItem.id}
								url={activeItem.url}
								filename={activeItem.filename}
								autoPlay
								variant="modal"
							/>
						) : (
							<img
								key={activeItem.id}
								src={activeItem.url}
								alt={activeItem.filename}
								className="max-w-full max-h-[76dvh] rounded-2xl object-contain shadow-2xl"
							/>
						)}

						{items.length > 1 && (
							<button
								type="button"
								aria-label="Next"
								onClick={() => setViewerIndex((viewerIndex + 1) % items.length)}
								className="absolute right-2 z-10 w-10 h-10 rounded-full bg-[var(--c-coffee-deep)]/85 hover:bg-[var(--c-coffee)] text-[var(--c-ink)] flex items-center justify-center cursor-pointer"
							>
								<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
									<polyline points="9 18 15 12 9 6" />
								</svg>
							</button>
						)}
					</div>
				</div>
			)}
		</>
	)
}

export function ImageGroupCard({
	images,
	onOpenLightbox,
}: {
	images: { id: string; url: string; filename: string }[]
	onOpenLightbox: (url: string, filename: string) => void
}) {
	if (images.length === 0) return null

	if (images.length === 1) {
		const img = images[0]
		return (
			<button
				type="button"
				onClick={(e) => {
					e.stopPropagation()
					onOpenLightbox(img.url, img.filename)
				}}
				className="block w-full rounded-[18px] overflow-hidden bg-black/25 shadow-lg shadow-black/35 cursor-pointer group"
			>
				<img
					src={img.url}
					alt={img.filename}
					loading="lazy"
					className="w-full max-h-[340px] object-cover transition-transform duration-200 group-hover:scale-[1.015]"
				/>
			</button>
		)
	}

	if (images.length === 2) {
		return (
			<div className="grid grid-cols-2 gap-1 rounded-[18px] overflow-hidden shadow-lg shadow-black/35 bg-black/25">
				{images.map((img) => (
					<button
						key={img.id}
						type="button"
						onClick={(e) => {
							e.stopPropagation()
							onOpenLightbox(img.url, img.filename)
						}}
						className="aspect-[4/5] overflow-hidden cursor-pointer group"
					>
						<img
							src={img.url}
							alt={img.filename}
							loading="lazy"
							className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
						/>
					</button>
				))}
			</div>
		)
	}

	if (images.length === 3) {
		return (
			<div className="grid grid-cols-2 gap-1 rounded-[18px] overflow-hidden shadow-lg shadow-black/35 bg-black/25">
				<button
					type="button"
					onClick={(e) => {
						e.stopPropagation()
						onOpenLightbox(images[0].url, images[0].filename)
					}}
					className="row-span-2 aspect-[3/4] overflow-hidden cursor-pointer group"
				>
					<img
						src={images[0].url}
						alt={images[0].filename}
						loading="lazy"
						className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
					/>
				</button>
				{images.slice(1, 3).map((img) => (
					<button
						key={img.id}
						type="button"
						onClick={(e) => {
							e.stopPropagation()
							onOpenLightbox(img.url, img.filename)
						}}
						className="aspect-square overflow-hidden cursor-pointer group"
					>
						<img
							src={img.url}
							alt={img.filename}
							loading="lazy"
							className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
						/>
					</button>
				))}
			</div>
		)
	}

	const extra = images.length - 4
	return (
		<div className="grid grid-cols-2 gap-1 rounded-[18px] overflow-hidden shadow-lg shadow-black/35 bg-black/25">
			{images.slice(0, 4).map((img, i) => (
				<button
					key={img.id}
					type="button"
					onClick={(e) => {
						e.stopPropagation()
						onOpenLightbox(img.url, img.filename)
					}}
					className="relative aspect-square overflow-hidden cursor-pointer group"
				>
					<img
						src={img.url}
						alt={img.filename}
						loading="lazy"
						className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
					/>
					{i === 3 && extra > 0 && (
						<div className="absolute inset-0 bg-black/55 flex items-center justify-center text-[22px] font-bold text-[var(--c-ink)]">
							+{extra}
						</div>
					)}
				</button>
			))}
		</div>
	)
}
