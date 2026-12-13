import { useEffect, useMemo, useRef, useState } from 'react'
import type { FileAsset } from '../../../lib/types'
import { DocumentViewerModal } from './DocumentViewerModal'
import { formatBytes, friendlyFormatLabel, getDocTypeLabel } from './formatters'

export function DocumentMessageCard({
	asset,
	url,
}: {
	asset: FileAsset
	url?: string | null
}) {
	const canvasRef = useRef<HTMLCanvasElement | null>(null)
	const [renderedCover, setRenderedCover] = useState(false)
	const [pageAspect, setPageAspect] = useState<number>(0.76)
	const [viewerOpen, setViewerOpen] = useState(false)

	const { ext, accent } = useMemo(
		() => getDocTypeLabel(asset.filename, asset.contentType),
		[asset.filename, asset.contentType]
	)
	const isPdf = ext === 'PDF'
	const sizeLabel = formatBytes(asset.sizeBytes)
	const formatLabel = useMemo(() => friendlyFormatLabel(asset), [asset])

	useEffect(() => {
		if (!isPdf || !url) return
		let cancelled = false

		void (async () => {
			try {
				const pdfjs = await import('pdfjs-dist')
				if (!pdfjs.GlobalWorkerOptions.workerSrc) {
					pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`
				}
				const loadingTask = pdfjs.getDocument({ url, withCredentials: false })
				const pdf = await loadingTask.promise
				if (cancelled) return
				const page = await pdf.getPage(1)
				if (cancelled) return

				const baseViewport = page.getViewport({ scale: 1 })
				const ratio = baseViewport.width / baseViewport.height
				if (Number.isFinite(ratio) && ratio > 0.4 && ratio < 1.8) {
					setPageAspect(ratio)
				}

				const canvas = canvasRef.current
				if (!canvas) return
				const targetWidth = 420
				const scale = targetWidth / baseViewport.width
				const viewport = page.getViewport({ scale })
				canvas.width = viewport.width
				canvas.height = viewport.height

				const ctx = canvas.getContext('2d')
				if (!ctx) return
				await page.render({ canvasContext: ctx, viewport, canvas }).promise
				if (!cancelled) setRenderedCover(true)
			} catch {
				// Fallback to editorial document cover
			}
		})()

		return () => {
			cancelled = true
		}
	}, [isPdf, url])

	const displayTitle = asset.filename.replace(/\.[^.]+$/, '') || asset.filename

	return (
		<>
			<button
				type="button"
				data-no-pane-swipe="true"
				onClick={(e) => {
					e.stopPropagation()
					setViewerOpen(true)
				}}
				aria-label={`Open ${asset.filename}`}
				className="block w-[220px] sm:w-[244px] text-left rounded-[18px] overflow-hidden bg-[var(--c-coffee-deep)] shadow-lg shadow-black/45 hover:brightness-105 transition cursor-pointer group"
			>
				{/* Cover / First Page Area */}
				<div
					style={isPdf ? { aspectRatio: String(pageAspect) } : undefined}
					className={`relative w-full bg-[var(--c-coffee)] overflow-hidden flex items-center justify-center ${
						isPdf ? '' : 'min-h-[138px]'
					}`}
				>
					{isPdf && (
						<canvas
							ref={canvasRef}
							className={`w-full h-full object-cover transition-opacity duration-200 ${
								renderedCover ? 'opacity-100' : 'opacity-0 absolute inset-0'
							}`}
						/>
					)}

					{!renderedCover && (
						<div className="w-full h-full p-4 flex flex-col justify-between gap-3 bg-gradient-to-br from-[var(--c-coffee)] to-[var(--c-coffee-deep)]">
							<div className="flex items-center justify-between gap-2">
								<span className="px-2 py-0.5 rounded-full bg-[var(--c-surface-2)] text-[10px] font-bold tracking-wider text-[var(--c-accent)]">
									{ext}
								</span>
								<span className="text-[11px] font-medium text-[var(--c-ink-muted)] group-hover:text-[var(--c-accent)] transition">
									Tap to read
								</span>
							</div>

							<div className="space-y-1.5">
								<div className="text-[14px] font-semibold text-[var(--c-ink)] line-clamp-3 leading-snug">
									{displayTitle}
								</div>
								{asset.previewText ? (
									<div className="text-[11px] text-[var(--c-ink-muted)] line-clamp-2 leading-relaxed">
										{asset.previewText}
									</div>
								) : (
									<div className="text-[11px] text-[var(--c-ink-muted)]">
										{formatLabel}
									</div>
								)}
							</div>
						</div>
					)}
				</div>

				{/* Bottom Document Meta Bar */}
				<div className="px-3 py-2.5 bg-[var(--c-coffee-deep)] flex items-center gap-2.5">
					<div
						style={{ color: accent }}
						className="w-8 h-8 rounded-xl bg-[var(--c-coffee)] flex items-center justify-center shrink-0"
					>
						<svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
							<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
							<polyline points="14 2 14 8 20 8" />
							<line x1="8" y1="13" x2="16" y2="13" />
							<line x1="8" y1="17" x2="13" y2="17" />
						</svg>
					</div>
					<div className="min-w-0 flex-1">
						<div className="text-[13px] font-semibold text-[var(--c-ink)] truncate">
							{asset.filename}
						</div>
						<div className="text-[11px] text-[var(--c-ink-muted)] truncate">
							{ext}
							{sizeLabel ? ` · ${sizeLabel}` : ''}
						</div>
					</div>
				</div>
			</button>

			{viewerOpen && (
				<DocumentViewerModal
					asset={asset}
					url={url}
					onClose={() => setViewerOpen(false)}
				/>
			)}
		</>
	)
}
