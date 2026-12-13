const URL_REGEX = /(https?:\/\/[^\s<>"']+)/i

export function extractFirstUrl(text: string): string | null {
	if (!text) return null
	const m = text.match(URL_REGEX)
	if (!m) return null
	return m[1].replace(/[.,!?;:)\]]+$/, '')
}

export function LinkPreviewCard({ url }: { url: string }) {
	let host = url
	let pathLabel = ''
	try {
		const parsed = new URL(url)
		host = parsed.hostname.replace(/^www\./, '')
		const cleanPath = parsed.pathname.replace(/\/$/, '')
		pathLabel = cleanPath && cleanPath !== '/' ? decodeURIComponent(cleanPath) : parsed.href
	} catch {
		// keep raw
	}

	return (
		<a
			href={url}
			target="_blank"
			rel="noopener noreferrer"
			onClick={(e) => e.stopPropagation()}
			className="mt-2 flex items-center gap-3 rounded-[14px] bg-black/25 hover:bg-black/35 px-3 py-2.5 transition group"
		>
			<div className="w-9 h-9 rounded-xl bg-[var(--c-coffee)] text-[var(--c-accent)] flex items-center justify-center shrink-0">
				<svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
					<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
					<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
				</svg>
			</div>
			<div className="min-w-0 flex-1">
				<div className="text-[13px] font-semibold text-[var(--c-ink)] truncate">{host}</div>
				<div className="text-[12px] text-[var(--c-ink-muted)] truncate">{pathLabel}</div>
			</div>
			<svg
				className="w-4 h-4 text-[var(--c-ink-muted)] group-hover:text-[var(--c-accent)] shrink-0 transition"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
				<polyline points="15 3 21 3 21 9" />
				<line x1="10" y1="14" x2="21" y2="3" />
			</svg>
		</a>
	)
}
