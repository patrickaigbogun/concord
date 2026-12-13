import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
	type DocxBlock,
	detectDocumentFormat,
	extractDocxBlocks,
	formatJsonPretty,
	parseCsvRows,
} from '../../../lib/docxReader'
import type { FileAsset } from '../../../lib/types'
import { formatBytes, friendlyFormatLabel } from './formatters'

export interface DocumentViewerModalProps {
	asset: FileAsset
	url?: string | null
	onClose: () => void
}

function renderInlineMarkdown(text: string): ReactNode[] {
	const nodes: ReactNode[] = []
	const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g
	let lastIndex = 0
	let match: RegExpExecArray | null

	while ((match = pattern.exec(text)) !== null) {
		if (match.index > lastIndex) {
			nodes.push(text.slice(lastIndex, match.index))
		}
		const token = match[0]
		if (token.startsWith('**') && token.endsWith('**')) {
			nodes.push(
				<strong key={`b-${match.index}`} className="font-semibold text-[var(--c-ink)]">
					{token.slice(2, -2)}
				</strong>
			)
		} else if (token.startsWith('`') && token.endsWith('`')) {
			nodes.push(
				<code
					key={`c-${match.index}`}
					className="px-1.5 py-0.5 rounded bg-[var(--c-coffee-deep)] text-[var(--c-accent)] font-mono text-[0.9em]"
				>
					{token.slice(1, -1)}
				</code>
			)
		}
		lastIndex = pattern.lastIndex
	}

	if (lastIndex < text.length) {
		nodes.push(text.slice(lastIndex))
	}
	return nodes
}

function MarkdownDocumentBody({ content }: { content: string }) {
	const lines = content.replace(/\r\n/g, '\n').split('\n')
	const blocks: ReactNode[] = []
	let i = 0

	while (i < lines.length) {
		const trimmed = lines[i].trim()
		if (!trimmed) {
			i++
			continue
		}
		if (trimmed.startsWith('### ')) {
			blocks.push(
				<h3 key={`h3-${i}`} className="text-[17px] font-bold text-[var(--c-ink)] mt-4 first:mt-0">
					{renderInlineMarkdown(trimmed.slice(4))}
				</h3>
			)
			i++
			continue
		}
		if (trimmed.startsWith('## ')) {
			blocks.push(
				<h2 key={`h2-${i}`} className="text-[19px] font-bold text-[var(--c-ink)] mt-5 first:mt-0">
					{renderInlineMarkdown(trimmed.slice(3))}
				</h2>
			)
			i++
			continue
		}
		if (trimmed.startsWith('# ')) {
			blocks.push(
				<h1 key={`h1-${i}`} className="text-[22px] font-bold text-[var(--c-ink)] mt-5 first:mt-0">
					{renderInlineMarkdown(trimmed.slice(2))}
				</h1>
			)
			i++
			continue
		}
		if (trimmed.startsWith('> ')) {
			const quoteLines: string[] = []
			while (i < lines.length && lines[i].trim().startsWith('> ')) {
				quoteLines.push(lines[i].trim().slice(2))
				i++
			}
			blocks.push(
				<blockquote
					key={`q-${i}`}
					className="pl-4 border-l-2 border-[var(--c-accent)]/60 text-[var(--c-ink-body)] italic font-editorial text-[16px] leading-relaxed"
				>
					{quoteLines.map((ql, idx) => (
						<Fragment key={idx}>
							{renderInlineMarkdown(ql)}
							{idx < quoteLines.length - 1 && <br />}
						</Fragment>
					))}
				</blockquote>
			)
			continue
		}
		if (/^[-*]\s+/.test(trimmed)) {
			const items: string[] = []
			while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
				items.push(lines[i].trim().replace(/^[-*]\s+/, ''))
				i++
			}
			blocks.push(
				<ul key={`ul-${i}`} className="list-disc pl-5 space-y-1.5 text-[15px] text-[var(--c-ink-body)] leading-relaxed">
					{items.map((item, idx) => (
						<li key={idx}>{renderInlineMarkdown(item)}</li>
					))}
				</ul>
			)
			continue
		}
		const paraLines: string[] = []
		while (
			i < lines.length &&
			lines[i].trim() &&
			!lines[i].trim().startsWith('#') &&
			!lines[i].trim().startsWith('> ') &&
			!/^[-*]\s+/.test(lines[i].trim())
		) {
			paraLines.push(lines[i].trim())
			i++
		}
		blocks.push(
			<p key={`p-${i}`} className="text-[15px] leading-relaxed text-[var(--c-ink-body)]">
				{renderInlineMarkdown(paraLines.join(' '))}
			</p>
		)
	}

	return <div className="space-y-3.5 select-text">{blocks}</div>
}

function PdfDocumentBody({ url }: { url: string }) {
	const scrollRef = useRef<HTMLDivElement | null>(null)
	const pagesContainerRef = useRef<HTMLDivElement | null>(null)
	const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
	const [errText, setErrText] = useState<string | null>(null)
	const [pageCount, setPageCount] = useState(0)
	const [currentPage, setCurrentPage] = useState(1)
	const [zoom, setZoom] = useState(1)

	useEffect(() => {
		let cancelled = false
		const container = pagesContainerRef.current
		if (!container) return

		container.innerHTML = ''
		setStatus('loading')
		setErrText(null)

		void (async () => {
			try {
				const pdfjs = await import('pdfjs-dist')
				if (!pdfjs.GlobalWorkerOptions.workerSrc) {
					pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`
				}

				const loadingTask = pdfjs.getDocument({ url, withCredentials: false })
				const pdf = await loadingTask.promise
				if (cancelled) {
					void loadingTask.destroy()
					return
				}

				const total = pdf.numPages
				setPageCount(total)
				setStatus('ready')

				const availableWidth = Math.max(
					280,
					Math.min(820, (scrollRef.current?.clientWidth || window.innerWidth) - 32)
				)
				const dpr = Math.min(window.devicePixelRatio || 1, 2)

				for (let p = 1; p <= total; p++) {
					if (cancelled) break
					const page = await pdf.getPage(p)
					if (cancelled) break
					const baseViewport = page.getViewport({ scale: 1 })
					const fitScale = availableWidth / baseViewport.width
					const cssWidth = Math.round(baseViewport.width * fitScale * zoom)
					const cssHeight = Math.round(baseViewport.height * fitScale * zoom)
					const renderViewport = page.getViewport({ scale: fitScale * zoom * dpr })

					const wrapper = document.createElement('div')
					wrapper.dataset.pdfPage = String(p)
					wrapper.style.width = `${cssWidth}px`
					wrapper.style.margin = '0 auto 14px auto'

					const canvas = document.createElement('canvas')
					canvas.width = Math.floor(renderViewport.width)
					canvas.height = Math.floor(renderViewport.height)
					canvas.style.width = `${cssWidth}px`
					canvas.style.height = `${cssHeight}px`
					canvas.style.display = 'block'
					canvas.style.borderRadius = '12px'
					canvas.style.background = '#ffffff'
					canvas.style.boxShadow = '0 10px 30px rgba(0, 0, 0, 0.45)'

					const ctx = canvas.getContext('2d')
					if (ctx) {
						await page.render({ canvasContext: ctx, canvas, viewport: renderViewport }).promise
						if (!cancelled && pagesContainerRef.current) {
							wrapper.appendChild(canvas)
							pagesContainerRef.current.appendChild(wrapper)
						}
					}
				}
			} catch (err) {
				if (!cancelled) {
					setStatus('error')
					setErrText(err instanceof Error ? err.message : 'Unable to render PDF')
				}
			}
		})()

		return () => {
			cancelled = true
		}
	}, [url, zoom])

	const handleScroll = () => {
		const scroller = scrollRef.current
		const container = pagesContainerRef.current
		if (!scroller || !container) return
		const midY = scroller.getBoundingClientRect().top + scroller.clientHeight * 0.35
		const wrappers = container.querySelectorAll<HTMLElement>('[data-pdf-page]')
		for (const el of Array.from(wrappers)) {
			const rect = el.getBoundingClientRect()
			if (rect.top <= midY && rect.bottom >= midY) {
				const num = Number(el.dataset.pdfPage)
				if (num && num !== currentPage) setCurrentPage(num)
				break
			}
		}
	}

	const jumpToPage = (target: number) => {
		if (!pagesContainerRef.current || pageCount === 0) return
		const clamped = Math.max(1, Math.min(pageCount, target))
		setCurrentPage(clamped)
		const el = pagesContainerRef.current.querySelector<HTMLElement>(
			`[data-pdf-page="${clamped}"]`
		)
		el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
	}

	return (
		<div className="flex-1 min-h-0 flex flex-col">
			{/* PDF Page & Zoom Toolbar */}
			<div className="px-4 py-2 bg-[var(--c-coffee-deep)] border-b border-[var(--c-surface-1)] flex items-center justify-between gap-3 shrink-0">
				<div className="flex items-center gap-1.5">
					<button
						type="button"
						onClick={() => jumpToPage(currentPage - 1)}
						disabled={currentPage <= 1}
						aria-label="Previous page"
						className="w-8 h-8 rounded-full bg-[var(--c-surface-1)] hover:bg-[var(--c-surface-2)] disabled:opacity-35 text-[var(--c-ink)] flex items-center justify-center transition cursor-pointer"
					>
						<svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
							<polyline points="15 18 9 12 15 6" />
						</svg>
					</button>
					<span className="text-[12px] font-semibold text-[var(--c-ink-body)] tabular-nums px-2">
						{pageCount > 0 ? `${currentPage} / ${pageCount}` : 'Loading…'}
					</span>
					<button
						type="button"
						onClick={() => jumpToPage(currentPage + 1)}
						disabled={pageCount === 0 || currentPage >= pageCount}
						aria-label="Next page"
						className="w-8 h-8 rounded-full bg-[var(--c-surface-1)] hover:bg-[var(--c-surface-2)] disabled:opacity-35 text-[var(--c-ink)] flex items-center justify-center transition cursor-pointer"
					>
						<svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
							<polyline points="9 18 15 12 9 6" />
						</svg>
					</button>
				</div>

				<div className="flex items-center gap-1">
					<button
						type="button"
						onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
						aria-label="Zoom out"
						className="w-8 h-8 rounded-full bg-[var(--c-surface-1)] hover:bg-[var(--c-surface-2)] text-[var(--c-ink)] text-[15px] font-bold flex items-center justify-center transition cursor-pointer"
					>
						−
					</button>
					<button
						type="button"
						onClick={() => setZoom(1)}
						aria-label="Reset zoom"
						className="px-2.5 h-8 rounded-full bg-[var(--c-surface-1)] hover:bg-[var(--c-surface-2)] text-[12px] font-semibold text-[var(--c-ink-body)] tabular-nums transition cursor-pointer"
					>
						{Math.round(zoom * 100)}%
					</button>
					<button
						type="button"
						onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
						aria-label="Zoom in"
						className="w-8 h-8 rounded-full bg-[var(--c-surface-1)] hover:bg-[var(--c-surface-2)] text-[var(--c-ink)] text-[15px] font-bold flex items-center justify-center transition cursor-pointer"
					>
						+
					</button>
				</div>
			</div>

			{/* Scrollable Pages Area */}
			<div
				ref={scrollRef}
				onScroll={handleScroll}
				className="flex-1 min-h-0 overflow-auto px-4 py-5"
			>
				{status === 'loading' && (
					<div className="max-w-md mx-auto mt-10 rounded-2xl bg-[var(--c-coffee)] p-6 text-center text-[14px] text-[var(--c-ink-muted)]">
						Rendering PDF pages…
					</div>
				)}
				{status === 'error' && (
					<div className="max-w-md mx-auto mt-10 rounded-2xl bg-[var(--c-coffee)] p-5 space-y-2 text-[14px] text-[var(--c-ink-body)]">
						<div className="font-semibold text-[var(--c-ink)]">Could not render PDF</div>
						<div className="text-[12px] text-[var(--c-ink-muted)]">{errText}</div>
					</div>
				)}
				<div ref={pagesContainerRef} className="w-full" />
			</div>
		</div>
	)
}

function DocxDocumentBody({ url, fallbackText }: { url?: string | null; fallbackText?: string }) {
	const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
	const [blocks, setBlocks] = useState<DocxBlock[]>([])
	const [errorMsg, setErrorMsg] = useState<string | null>(null)

	useEffect(() => {
		let cancelled = false
		if (!url) {
			setStatus('error')
			setErrorMsg('Document URL is unavailable.')
			return
		}
		setStatus('loading')
		setErrorMsg(null)

		void (async () => {
			try {
				const res = await fetch(url)
				if (!res.ok) throw new Error(`HTTP ${res.status}`)
				const buf = await res.arrayBuffer()
				const parsed = await extractDocxBlocks(buf)
				if (!cancelled) {
					setBlocks(parsed)
					setStatus('ready')
				}
			} catch (err) {
				if (!cancelled) {
					setStatus('error')
					setErrorMsg(err instanceof Error ? err.message : 'Unable to read .docx document')
				}
			}
		})()

		return () => {
			cancelled = true
		}
	}, [url])

	return (
		<div className="flex-1 min-h-0 overflow-y-auto px-4 py-6">
			<div className="max-w-2xl mx-auto rounded-3xl bg-[var(--c-coffee)] p-6 sm:p-8 shadow-xl">
				{status === 'loading' && (
					<div className="py-12 text-center text-[14px] text-[var(--c-ink-muted)]">
						Opening Word document…
					</div>
				)}

				{status === 'error' && (
					<div className="space-y-3">
						<div className="text-[15px] font-semibold text-[var(--c-ink)]">
							Could not parse document preview
						</div>
						<div className="text-[13px] text-[var(--c-ink-muted)]">{errorMsg}</div>
						{fallbackText && (
							<p className="pt-2 text-[15px] leading-relaxed text-[var(--c-ink-body)] whitespace-pre-wrap select-text">
								{fallbackText}
							</p>
						)}
					</div>
				)}

				{status === 'ready' && blocks.length === 0 && (
					<div className="py-10 text-center text-[14px] text-[var(--c-ink-muted)]">
						This document contains no extractable text.
					</div>
				)}

				{status === 'ready' && blocks.length > 0 && (
					<article className="space-y-3.5 select-text">
						{blocks.map((block, idx) => {
							if (block.kind === 'heading') {
								const cls =
									block.level === 1
										? 'text-[22px] font-bold text-[var(--c-ink)] mt-5 first:mt-0 leading-snug font-heading'
										: block.level === 2
											? 'text-[18px] font-bold text-[var(--c-ink)] mt-4 first:mt-0 leading-snug font-heading'
											: 'text-[16px] font-semibold text-[var(--c-ink)] mt-3 first:mt-0 leading-snug'
								return (
									<h2 key={idx} className={cls}>
										{block.text}
									</h2>
								)
							}
							if (block.kind === 'list-item') {
								return (
									<div key={idx} className="flex items-start gap-2.5 pl-2 text-[15px] leading-relaxed text-[var(--c-ink-body)]">
										<span className="mt-2 w-1.5 h-1.5 rounded-full bg-[var(--c-accent)] shrink-0" />
										<span className="whitespace-pre-wrap">{block.text}</span>
									</div>
								)
							}
							return (
								<p key={idx} className="text-[15px] leading-relaxed text-[var(--c-ink-body)] whitespace-pre-wrap">
									{block.text}
								</p>
							)
						})}
					</article>
				)}
			</div>
		</div>
	)
}

function TextDocumentBody({
	format,
	url,
	fallbackText,
}: {
	format: 'markdown' | 'csv' | 'json' | 'code' | 'text'
	url?: string | null
	fallbackText?: string
}) {
	const [content, setContent] = useState<string>(fallbackText || '')
	const [loading, setLoading] = useState(Boolean(url && !fallbackText))
	const [copied, setCopied] = useState(false)

	useEffect(() => {
		if (!url) return
		let cancelled = false
		setLoading(!fallbackText)

		void (async () => {
			try {
				const res = await fetch(url)
				if (!res.ok) return
				const text = await res.text()
				if (!cancelled && text) {
					setContent(text)
				}
			} catch {
				// Keep fallbackText if fetch fails
			} finally {
				if (!cancelled) setLoading(false)
			}
		})()

		return () => {
			cancelled = true
		}
	}, [url, fallbackText])

	const displayText = useMemo(() => {
		if (format === 'json') return formatJsonPretty(content)
		return content
	}, [content, format])

	const handleCopy = async () => {
		try {
			await navigator.clipboard.writeText(displayText)
			setCopied(true)
			setTimeout(() => setCopied(false), 1800)
		} catch {
			// Clipboard unavailable
		}
	}

	if (loading) {
		return (
			<div className="flex-1 flex items-center justify-center p-6 text-[14px] text-[var(--c-ink-muted)]">
				Loading document…
			</div>
		)
	}

	if (format === 'markdown') {
		return (
			<div className="flex-1 min-h-0 overflow-y-auto px-4 py-6">
				<div className="max-w-2xl mx-auto rounded-3xl bg-[var(--c-coffee)] p-6 sm:p-8 shadow-xl">
					<MarkdownDocumentBody content={displayText || 'No content available.'} />
				</div>
			</div>
		)
	}

	if (format === 'csv') {
		const rows = parseCsvRows(displayText)
		return (
			<div className="flex-1 min-h-0 overflow-auto px-4 py-6">
				<div className="max-w-4xl mx-auto rounded-2xl bg-[var(--c-coffee)] overflow-x-auto shadow-xl">
					{rows.length === 0 ? (
						<div className="p-6 text-[14px] text-[var(--c-ink-muted)]">Empty CSV file.</div>
					) : (
						<table className="w-full text-left border-collapse text-[13px] select-text">
							<thead>
								<tr className="bg-[var(--c-coffee-deep)] text-[var(--c-ink)]">
									{rows[0].map((cell, cIdx) => (
										<th key={cIdx} className="px-3.5 py-2.5 font-semibold whitespace-nowrap border-b border-[var(--c-surface-2)]">
											{cell}
										</th>
									))}
								</tr>
							</thead>
							<tbody>
								{rows.slice(1).map((row, rIdx) => (
									<tr key={rIdx} className="border-b border-[var(--c-surface-1)] hover:bg-[var(--c-surface-1)]">
										{row.map((cell, cIdx) => (
											<td key={cIdx} className="px-3.5 py-2 text-[var(--c-ink-body)] whitespace-nowrap">
												{cell}
											</td>
										))}
									</tr>
								))}
							</tbody>
						</table>
					)}
				</div>
			</div>
		)
	}

	const lines = (displayText || 'No preview available.').replace(/\r\n/g, '\n').split('\n')

	return (
		<div className="flex-1 min-h-0 overflow-y-auto px-4 py-5">
			<div className="max-w-4xl mx-auto space-y-2.5">
				<div className="flex items-center justify-between">
					<span className="text-[12px] text-[var(--c-ink-muted)] tabular-nums">
						{lines.length} {lines.length === 1 ? 'line' : 'lines'}
					</span>
					<button
						type="button"
						onClick={handleCopy}
						className="px-3 py-1.5 rounded-full bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[12px] font-semibold text-[var(--c-ink)] transition cursor-pointer"
					>
						{copied ? 'Copied' : 'Copy'}
					</button>
				</div>
				<div className="rounded-2xl bg-[var(--c-coffee-deep)] overflow-x-auto shadow-xl select-text">
					<div className="py-3.5 font-mono text-[13px] leading-relaxed min-w-max">
						{lines.map((line, idx) => (
							<div key={idx} className="flex hover:bg-[var(--c-surface-1)] px-3.5">
								<span className="w-9 pr-3 text-right select-none text-[var(--c-ink-dim)] tabular-nums shrink-0">
									{idx + 1}
								</span>
								<span className="text-[var(--c-ink-body)] whitespace-pre">{line || ' '}</span>
							</div>
						))}
					</div>
				</div>
			</div>
		</div>
	)
}

export function DocumentViewerModal({ asset, url, onClose }: DocumentViewerModalProps) {
	const swipeStartYRef = useRef<number | null>(null)
	const format = useMemo(
		() => detectDocumentFormat(asset.filename, asset.contentType),
		[asset.filename, asset.contentType]
	)
	const sizeLabel = formatBytes(asset.sizeBytes)

	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') onClose()
		}
		window.addEventListener('keydown', onKeyDown)
		return () => window.removeEventListener('keydown', onKeyDown)
	}, [onClose])

	const handleHeaderTouchStart = (e: React.TouchEvent) => {
		swipeStartYRef.current = e.touches[0]?.clientY ?? null
	}

	const handleHeaderTouchEnd = (e: React.TouchEvent) => {
		if (swipeStartYRef.current === null) return
		const endY = e.changedTouches[0]?.clientY ?? swipeStartYRef.current
		if (endY - swipeStartYRef.current > 64) {
			onClose()
		}
		swipeStartYRef.current = null
	}

	const modal = (
		<div
			role="dialog"
			aria-modal="true"
			aria-label={asset.filename}
			data-no-pane-swipe="true"
			onClick={(e) => e.stopPropagation()}
			className="fixed inset-0 z-50 bg-[var(--c-bg)] text-[var(--c-ink-body)] flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
		>
			{/* Top Header Bar (supports swipe-down to dismiss on touch devices) */}
			<header
				onTouchStart={handleHeaderTouchStart}
				onTouchEnd={handleHeaderTouchEnd}
				className="px-3 sm:px-5 py-3 bg-[var(--c-coffee-deep)] border-b border-[var(--c-surface-1)] flex items-center justify-between gap-3 shrink-0"
			>
				<div className="flex items-center gap-2.5 min-w-0">
					<button
						type="button"
						onClick={onClose}
						aria-label="Close document"
						className="w-9 h-9 rounded-full bg-[var(--c-surface-1)] hover:bg-[var(--c-surface-2)] text-[var(--c-ink)] flex items-center justify-center shrink-0 transition cursor-pointer"
					>
						<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
							<path d="M15 18l-6-6 6-6" />
						</svg>
					</button>
					<div className="min-w-0">
						<div className="text-[15px] font-semibold text-[var(--c-ink)] truncate">
							{asset.filename}
						</div>
						<div className="text-[12px] text-[var(--c-ink-muted)] truncate">
							{friendlyFormatLabel(asset)}
							{sizeLabel ? ` · ${sizeLabel}` : ''}
						</div>
					</div>
				</div>

				{/* Optional Secondary Save / Download Action */}
				{url && (
					<a
						href={url}
						download={asset.filename}
						target="_blank"
						rel="noopener noreferrer"
						aria-label="Save or download file"
						title="Save / Download"
						className="w-9 h-9 rounded-full bg-[var(--c-surface-1)] hover:bg-[var(--c-surface-2)] text-[var(--c-ink-body)] hover:text-[var(--c-accent)] flex items-center justify-center shrink-0 transition"
					>
						<svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
							<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
							<polyline points="7 10 12 15 17 10" />
							<line x1="12" y1="15" x2="12" y2="3" />
						</svg>
					</a>
				)}
			</header>

			{/* Document Body */}
			{format === 'pdf' && url ? (
				<PdfDocumentBody url={url} />
			) : format === 'docx' ? (
				<DocxDocumentBody url={url} fallbackText={asset.previewText} />
			) : format === 'markdown' ||
			  format === 'csv' ||
			  format === 'json' ||
			  format === 'code' ||
			  format === 'text' ? (
				<TextDocumentBody format={format} url={url} fallbackText={asset.previewText} />
			) : (
				<div className="flex-1 flex items-center justify-center p-6">
					<div className="max-w-md w-full rounded-3xl bg-[var(--c-coffee)] p-6 text-center space-y-4">
						<div className="text-[16px] font-semibold text-[var(--c-ink)] truncate">
							{asset.filename}
						</div>
						<p className="text-[13px] text-[var(--c-ink-muted)] leading-relaxed">
							{asset.previewText ||
								`Inline preview is not available for ${friendlyFormatLabel(asset)} files yet.`}
						</p>
						{url && (
							<a
								href={url}
								download={asset.filename}
								target="_blank"
								rel="noopener noreferrer"
								className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-[var(--c-accent)] text-[var(--c-bg)] text-[13px] font-bold hover:bg-[var(--c-accent-hover)] transition"
							>
								Save File
							</a>
						)}
					</div>
				</div>
			)}
		</div>
	)

	if (typeof document === 'undefined') return modal
	return createPortal(modal, document.body)
}
