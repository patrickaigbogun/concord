import { useEffect, useState } from 'react'
import type { FileAsset, Space } from '../../lib/types'
import { safeHttpsUrl, safeMediaUrl } from '../../lib/url'
import { DocumentViewerModal } from './media/DocumentViewerModal'
import { VideoPlayer } from './media/VideoPlayer'
import { formatBytes, friendlyFormatLabel, shortFormatBadge } from './media/formatters'

interface RightSpacePanelProps {
	space: Space
	files: FileAsset[]
}

type HubTab = 'media' | 'docs' | 'links'

export function RightSpacePanel({ space, files }: RightSpacePanelProps) {
	const [tab, setTab] = useState<HubTab>('media')
	const [activeDoc, setActiveDoc] = useState<FileAsset | null>(null)
	const [lightboxImage, setLightboxImage] = useState<FileAsset | null>(null)
	const [activeVideo, setActiveVideo] = useState<FileAsset | null>(null)

	const media = files.filter((f) => f.kind === 'image' || f.kind === 'video' || f.kind === 'audio')
	const docs = files.filter((f) => f.kind === 'doc')
	const links = files.filter((f) => f.kind === 'link')

	useEffect(() => {
		setActiveDoc(null)
		setLightboxImage(null)
		setActiveVideo(null)
	}, [space.id])

	useEffect(() => {
		if (!lightboxImage && !activeVideo) return
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				setLightboxImage(null)
				setActiveVideo(null)
			}
		}
		window.addEventListener('keydown', onKeyDown)
		return () => window.removeEventListener('keydown', onKeyDown)
	}, [lightboxImage, activeVideo])

	return (
		<aside className="h-full flex flex-col bg-[var(--c-chrome)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
			{/* Space Header (No Back button — swipe to close) */}
			<div className="px-4 pt-4 pb-3 flex items-center gap-3">
				<div
					className={`w-10 h-10 rounded-full bg-gradient-to-br ${space.orbGradient} shrink-0 flex items-center justify-center text-[15px] font-bold text-[var(--c-ink)]`}
				>
					{space.name[0]}
				</div>
				<div className="min-w-0">
					<h2 className="text-[18px] font-bold text-[var(--c-ink)] truncate font-heading">{space.name}</h2>
					<p className="text-[13px] text-[var(--c-ink-muted)] truncate">{space.description || 'Shared in Space'}</p>
				</div>
			</div>

			{/* 3 Clean Tabs: Media | Docs | Links */}
			<div className="px-4 pb-3.5">
				<div className="grid grid-cols-3 gap-1 bg-[var(--c-bg)] p-1 rounded-2xl">
					{(
						[
							['media', 'Media'],
							['docs', 'Docs'],
							['links', 'Links'],
						] as [HubTab, string][]
					).map(([key, label]) => (
						<button
							key={key}
							type="button"
							onClick={() => setTab(key)}
							className={`py-2 rounded-xl text-[14px] font-semibold transition cursor-pointer ${
								tab === key ? 'bg-[var(--c-coffee)] text-[var(--c-ink)]' : 'text-[var(--c-ink-muted)] hover:text-[var(--c-ink-body)]'
							}`}
						>
							{label}
						</button>
					))}
				</div>
			</div>

			{/* Content Area */}
			<div className="flex-1 overflow-y-auto no-scrollbar px-4 pb-6">
				{tab === 'media' && (
					<div className="grid grid-cols-2 gap-2.5">
						{media.length === 0 ? (
							<p className="col-span-2 text-[14px] text-[var(--c-ink-muted)] text-center py-10">
								No media shared yet.
							</p>
						) : (
							media.map((item) => {
								const safeUrl = safeMediaUrl(item.url)
								if (!safeUrl) return null
								if (item.kind === 'audio') {
									return (
										<div
											key={item.id}
											data-no-pane-swipe="true"
											className="col-span-2 rounded-2xl bg-[var(--c-coffee)] p-3.5 space-y-2"
										>
											<div className="flex items-center justify-between gap-2 text-[13px]">
												<span className="font-semibold text-[var(--c-ink)] truncate">{item.filename}</span>
												<span className="text-[12px] text-[var(--c-ink-muted)] shrink-0">Audio</span>
											</div>
											<audio src={safeUrl} controls preload="metadata" className="w-full h-9" />
										</div>
									)
								}
								if (item.kind === 'video') {
									return (
										<button
											key={item.id}
											type="button"
											onClick={() => setActiveVideo(item)}
											className="aspect-square rounded-2xl overflow-hidden relative bg-black flex items-center justify-center group cursor-pointer"
										>
											<video src={safeUrl} muted playsInline preload="metadata" className="w-full h-full object-cover opacity-85" />
											<div className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/15 transition">
												<span className="w-11 h-11 rounded-full bg-[var(--c-coffee-deep)]/85 flex items-center justify-center text-[var(--c-accent)]">
													<svg className="w-5 h-5 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
														<path d="M6 4l15 8-15 8V4z" />
													</svg>
												</span>
											</div>
										</button>
									)
								}
								return (
									<button
										key={item.id}
										type="button"
										onClick={() => setLightboxImage(item)}
										className="aspect-square rounded-2xl overflow-hidden block cursor-pointer"
									>
										<img
											src={safeUrl}
											alt={item.filename}
											className="w-full h-full object-cover hover:scale-105 transition duration-200"
										/>
									</button>
								)
							})
						)}
					</div>
				)}

				{tab === 'docs' && (
					<div className="space-y-2.5">
						{docs.length === 0 ? (
							<p className="text-[14px] text-[var(--c-ink-muted)] text-center py-10">No documents shared yet.</p>
						) : (
							docs.map((doc) => {
								const sizeLabel = formatBytes(doc.sizeBytes)
								return (
									<button
										key={doc.id}
										type="button"
										onClick={() => setActiveDoc(doc)}
										className="w-full text-left rounded-2xl bg-[var(--c-coffee)] hover:bg-[var(--c-coffee-hover)] p-4 transition cursor-pointer flex items-center justify-between gap-3"
									>
										<div className="min-w-0">
											<div className="text-[15px] font-semibold text-[var(--c-ink)] truncate">{doc.filename}</div>
											<div className="text-[13px] text-[var(--c-ink-muted)] mt-0.5">
												{friendlyFormatLabel(doc)}
												{sizeLabel ? ` · ${sizeLabel}` : ''}
											</div>
										</div>
										<span className="px-2.5 py-1 rounded-full bg-[var(--c-surface-2)] text-[11px] font-bold text-[var(--c-accent)] shrink-0">
											{shortFormatBadge(doc)}
										</span>
									</button>
								)
							})
						)}
					</div>
				)}

				{tab === 'links' && (
					<div className="space-y-2.5">
						{links.length === 0 ? (
							<p className="text-[14px] text-[var(--c-ink-muted)] text-center py-10">No links collected yet.</p>
						) : (
							links.map((l) => {
								const safeLink = safeHttpsUrl(l.url)
								if (!safeLink) return null
								return (
									<a
										key={l.id}
										href={safeLink}
										target="_blank"
										rel="noopener noreferrer"
										className="block rounded-2xl bg-[var(--c-coffee)] hover:bg-[var(--c-coffee-hover)] p-4 transition"
									>
										<div className="text-[14px] font-semibold text-[var(--c-accent)] truncate">{safeLink}</div>
										<div className="text-[12px] text-[var(--c-ink-muted)] mt-1">{l.createdAt}</div>
									</a>
								)
							})
						)}
					</div>
				)}
			</div>

			{/* Full-Screen In-App Document Viewer Modal (PDF, DOCX, Markdown, CSV, JSON, Text/Code) */}
			{activeDoc && (
				<DocumentViewerModal
					asset={activeDoc}
					url={safeMediaUrl(activeDoc.url)}
					onClose={() => setActiveDoc(null)}
				/>
			)}

			{/* Full-Screen In-App Video Player Modal */}
			{activeVideo && safeMediaUrl(activeVideo.url) && (
				<div
					role="dialog"
					aria-modal="true"
					aria-label={activeVideo.filename}
					data-no-pane-swipe="true"
					onClick={() => setActiveVideo(null)}
					className="fixed inset-0 z-50 bg-black/95 flex flex-col p-4 sm:p-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
				>
					<div
						onClick={(e) => e.stopPropagation()}
						className="flex items-center justify-between gap-3 pb-3"
					>
						<div className="min-w-0">
							<div className="text-[15px] font-semibold text-[var(--c-ink)] truncate">{activeVideo.filename}</div>
							<div className="text-[13px] text-[var(--c-ink-muted)]">
								{formatBytes(activeVideo.sizeBytes)}
								{activeVideo.createdAt ? ` · ${activeVideo.createdAt}` : ''}
							</div>
						</div>
						<button
							type="button"
							onClick={() => setActiveVideo(null)}
							aria-label="Close video"
							className="px-4 py-2 rounded-full bg-[var(--c-accent)] text-[var(--c-bg)] text-[13px] font-bold transition cursor-pointer shrink-0"
						>
							Close
						</button>
					</div>
					<div
						onClick={(e) => e.stopPropagation()}
						className="flex-1 flex items-center justify-center overflow-hidden"
					>
						<VideoPlayer
							url={safeMediaUrl(activeVideo.url)!}
							filename={activeVideo.filename}
							autoPlay
							variant="modal"
						/>
					</div>
				</div>
			)}

			{/* Full-Screen Media Lightbox Modal */}
			{lightboxImage && safeMediaUrl(lightboxImage.url) && (
				<div
					role="dialog"
					aria-modal="true"
					aria-label={lightboxImage.filename}
					onClick={() => setLightboxImage(null)}
					className="fixed inset-0 z-50 bg-black/95 flex flex-col p-4 sm:p-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
				>
					<div
						onClick={(e) => e.stopPropagation()}
						className="flex items-center justify-between gap-3 pb-3"
					>
						<div className="min-w-0">
							<div className="text-[15px] font-semibold text-[var(--c-ink)] truncate">{lightboxImage.filename}</div>
							<div className="text-[13px] text-[var(--c-ink-muted)]">
								{formatBytes(lightboxImage.sizeBytes)} &bull; {lightboxImage.createdAt}
							</div>
						</div>
						<div className="flex items-center gap-2 shrink-0">
							<a
								href={safeMediaUrl(lightboxImage.url) ?? undefined}
								download={lightboxImage.filename}
								target="_blank"
								rel="noopener noreferrer"
								className="px-3.5 py-2 rounded-full bg-[var(--c-coffee)] hover:bg-[var(--c-coffee-hover)] text-[13px] font-semibold text-[var(--c-ink-body)] transition"
							>
								Download
							</a>
							<button
								type="button"
								onClick={() => setLightboxImage(null)}
								aria-label="Close lightbox"
								className="px-4 py-2 rounded-full bg-[var(--c-accent)] text-[var(--c-bg)] text-[13px] font-bold transition cursor-pointer"
							>
								Close
							</button>
						</div>
					</div>
					<div
						onClick={(e) => e.stopPropagation()}
						className="flex-1 flex items-center justify-center overflow-hidden"
					>
						<img
							src={safeMediaUrl(lightboxImage.url) ?? undefined}
							alt={lightboxImage.filename}
							className="max-h-full max-w-full object-contain rounded-2xl"
						/>
					</div>
				</div>
			)}
		</aside>
	)
}
