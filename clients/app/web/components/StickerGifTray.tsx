import { useEffect, useRef, useState } from 'react'
import { hapticTap } from '../../lib/haptics'
import { uploadFile } from '../../lib/storage'
import type { FileAsset } from '../../lib/types'
import { isUuid } from '../../lib/url'

interface StickerGifTrayProps {
	spaceId: string
	keyboardHeight: number
	onClose: () => void
	onSendGif: (asset: FileAsset) => void
}

type TrayMode = 'stickers' | 'custom'

interface GifItem {
	id: string
	title: string
	url: string
	previewUrl: string
}

const CUSTOM_STICKERS_KEY = 'concord_custom_gif_stickers_v1'

const FALLBACK_STICKERS: GifItem[] = [
	{
		id: 'stk-nod',
		title: 'Respect Nod',
		url: 'https://media.giphy.com/media/NEvPzZ8bd1V4Y/giphy.gif',
		previewUrl: 'https://media.giphy.com/media/NEvPzZ8bd1V4Y/200w.gif',
	},
	{
		id: 'stk-clap',
		title: 'Applause',
		url: 'https://media.giphy.com/media/l3q2XhfQ8oCkm1Ts4/giphy.gif',
		previewUrl: 'https://media.giphy.com/media/l3q2XhfQ8oCkm1Ts4/200w.gif',
	},
	{
		id: 'stk-fire',
		title: 'Fire',
		url: 'https://media.giphy.com/media/nrXif9YExO9EI/giphy.gif',
		previewUrl: 'https://media.giphy.com/media/nrXif9YExO9EI/200w.gif',
	},
	{
		id: 'stk-laugh',
		title: 'Laughing',
		url: 'https://media.giphy.com/media/10JhviFuU2gWD6/giphy.gif',
		previewUrl: 'https://media.giphy.com/media/10JhviFuU2gWD6/200w.gif',
	},
	{
		id: 'stk-mindblown',
		title: 'Mind Blown',
		url: 'https://media.giphy.com/media/xT0xeJpnrWC4XWblEk/giphy.gif',
		previewUrl: 'https://media.giphy.com/media/xT0xeJpnrWC4XWblEk/200w.gif',
	},
	{
		id: 'stk-vibe',
		title: 'Vibing',
		url: 'https://media.giphy.com/media/GeimqsH0TLDt4tScGw/giphy.gif',
		previewUrl: 'https://media.giphy.com/media/GeimqsH0TLDt4tScGw/200w.gif',
	},
	{
		id: 'stk-typing',
		title: 'Cooking',
		url: 'https://media.giphy.com/media/13HgwGsXF0aiGY/giphy.gif',
		previewUrl: 'https://media.giphy.com/media/13HgwGsXF0aiGY/200w.gif',
	},
	{
		id: 'stk-peace',
		title: 'Peace Out',
		url: 'https://media.giphy.com/media/Ru9sjtZ09XOEg/giphy.gif',
		previewUrl: 'https://media.giphy.com/media/Ru9sjtZ09XOEg/200w.gif',
	},
]

function loadCustomStickers(): GifItem[] {
	if (typeof window === 'undefined') return []
	try {
		const raw = window.localStorage.getItem(CUSTOM_STICKERS_KEY)
		if (!raw) return []
		const parsed = JSON.parse(raw)
		return Array.isArray(parsed) ? parsed : []
	} catch {
		return []
	}
}

function saveCustomStickers(items: GifItem[]) {
	if (typeof window === 'undefined') return
	try {
		window.localStorage.setItem(CUSTOM_STICKERS_KEY, JSON.stringify(items.slice(0, 60)))
	} catch {
		// ignore storage quota errors
	}
}

async function searchPublicGifs(query: string, stickerOnly: boolean): Promise<GifItem[]> {
	const q = query.trim()
	const endpoint = q
		? `https://g.tenor.com/v1/search?q=${encodeURIComponent(q)}&key=LIVDSRZULELA&limit=16${stickerOnly ? '&searchfilter=sticker' : ''}`
		: `https://g.tenor.com/v1/trending?key=LIVDSRZULELA&limit=16${stickerOnly ? '&searchfilter=sticker' : ''}`
	const resp = await fetch(endpoint)
	if (!resp.ok) throw new Error('GIF search unavailable')
	const data = (await resp.json()) as {
		results?: {
			id: string
			content_description?: string
			media?: { tinygif?: { url?: string }; gif?: { url?: string } }[]
		}[]
	}
	const results = data.results || []
	return results
		.map((r) => {
			const media = r.media?.[0]
			const url = media?.gif?.url || media?.tinygif?.url || ''
			const previewUrl = media?.tinygif?.url || url
			return {
				id: r.id,
				title: r.content_description || 'Sticker',
				url,
				previewUrl,
			}
		})
		.filter((g) => Boolean(g.url))
}

export function StickerGifTray({ spaceId, keyboardHeight, onClose, onSendGif }: StickerGifTrayProps) {
	const dragStartYRef = useRef<number | null>(null)
	const [mode, setMode] = useState<TrayMode>('stickers')
	const [query, setQuery] = useState('')
	const [items, setItems] = useState<GifItem[]>(FALLBACK_STICKERS)
	const [loading, setLoading] = useState(false)
	const [customStickers, setCustomStickers] = useState<GifItem[]>(() => loadCustomStickers())
	const [uploadingCustom, setUploadingCustom] = useState(false)
	const [customError, setCustomError] = useState<string | null>(null)
	const customInputRef = useRef<HTMLInputElement>(null)

	useEffect(() => {
		if (mode === 'custom') return
		let cancelled = false
		const timer = setTimeout(() => {
			setLoading(true)
			void searchPublicGifs(query, mode === 'stickers')
				.then((res) => {
					if (!cancelled && res.length > 0) setItems(res)
				})
				.catch(() => {
					if (!cancelled) {
						const q = query.trim().toLowerCase()
						setItems(
							q
								? FALLBACK_STICKERS.filter((g) => g.title.toLowerCase().includes(q))
								: FALLBACK_STICKERS
						)
					}
				})
				.finally(() => {
					if (!cancelled) setLoading(false)
				})
		}, 240)
		return () => {
			cancelled = true
			clearTimeout(timer)
		}
	}, [query, mode])

	const handleSendItem = (gif: GifItem) => {
		hapticTap()
		onSendGif({
			id: `gif-${Date.now()}`,
			spaceId,
			filename: `${gif.title || 'sticker'}.gif`,
			contentType: 'image/gif',
			sizeBytes: 0,
			url: gif.url,
			kind: 'image',
			createdAt: 'Just now',
		})
		onClose()
	}

	const handleCreateCustomSticker = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0]
		e.target.value = ''
		if (!file) return
		setUploadingCustom(true)
		setCustomError(null)
		try {
			let stickerUrl: string
			try {
				const uploaded = await uploadFile(file, isUuid(spaceId) ? spaceId : undefined)
				stickerUrl = uploaded.url
			} catch {
				stickerUrl = URL.createObjectURL(file)
			}
			const created: GifItem = {
				id: `custom-${Date.now()}`,
				title: file.name.replace(/\.[^.]+$/, '') || 'Custom Sticker',
				url: stickerUrl,
				previewUrl: stickerUrl,
			}
			const next = [created, ...customStickers]
			setCustomStickers(next)
			saveCustomStickers(next)
			hapticTap()
		} catch (err) {
			setCustomError(err instanceof Error ? err.message : 'Could not save sticker')
		} finally {
			setUploadingCustom(false)
		}
	}

	const displayItems = mode === 'custom' ? customStickers : items

	return (
		<div
			data-no-pane-swipe="true"
			style={{ height: `${keyboardHeight}px` }}
			className="bg-[var(--c-chrome)] rounded-t-3xl px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] select-none flex flex-col gap-3 shrink-0 overflow-hidden transition-[height] duration-200 ease-out"
		>
			<div
				onTouchStart={(e) => {
					dragStartYRef.current = e.touches[0].clientY
				}}
				onTouchEnd={(e) => {
					if (dragStartYRef.current === null) return
					const dy = e.changedTouches[0].clientY - dragStartYRef.current
					dragStartYRef.current = null
					if (dy > 36) {
						hapticTap()
						onClose()
					}
				}}
				className="pt-0.5 pb-1 flex items-center justify-center shrink-0"
			>
				<span className="w-11 h-1.5 rounded-full bg-[var(--c-ink-body)]/20" />
			</div>
			<input
				ref={customInputRef}
				type="file"
				accept="image/gif,image/webp,image/png,image/jpeg"
				onChange={(e) => void handleCreateCustomSticker(e)}
				className="hidden"
			/>

			{/* Mode Switcher: Stickers | Custom */}
			<div className="flex items-center justify-between gap-2">
				<div className="flex items-center gap-1 bg-[var(--c-bg)] p-1 rounded-2xl">
					{(['stickers', 'custom'] as TrayMode[]).map((m) => (
						<button
							key={m}
							type="button"
							onClick={() => {
								hapticTap()
								setMode(m)
							}}
							className={`px-3.5 py-1.5 rounded-xl text-[13px] font-semibold transition cursor-pointer ${
								mode === m
									? 'bg-[var(--c-accent)] text-[var(--c-bg)]'
									: 'text-[var(--c-ink-muted)] hover:text-[var(--c-ink)]'
							}`}
						>
							{m === 'stickers' ? 'Stickers' : 'Custom'}
						</button>
					))}
				</div>

				{mode === 'custom' && (
					<button
						type="button"
						disabled={uploadingCustom}
						onClick={() => customInputRef.current?.click()}
						className="px-3.5 py-1.5 rounded-xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[13px] font-semibold text-[var(--c-accent)] cursor-pointer transition disabled:opacity-50"
					>
						{uploadingCustom ? 'Saving…' : '+ New Sticker'}
					</button>
				)}
			</div>

			{mode !== 'custom' && (
				<input
					type="text"
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					placeholder={mode === 'stickers' ? 'Search stickers…' : 'Search GIFs…'}
					className="w-full rounded-2xl bg-[var(--c-surface-2)] px-4 py-2.5 text-[14px] text-[var(--c-ink)] placeholder:text-[var(--c-ink-dim)] focus:outline-none"
				/>
			)}

			{customError && (
				<div className="rounded-xl bg-red-500/15 px-3 py-2 text-[12px] text-red-300">{customError}</div>
			)}

			{mode === 'custom' && customStickers.length === 0 ? (
				<button
					type="button"
					onClick={() => customInputRef.current?.click()}
					className="w-full py-10 rounded-2xl bg-[var(--c-bg)] hover:bg-[var(--c-surface-2)] flex flex-col items-center justify-center gap-2 text-center transition cursor-pointer"
				>
					<svg className="w-7 h-7 text-[var(--c-accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
						<line x1="12" y1="5" x2="12" y2="19" />
						<line x1="5" y1="12" x2="19" y2="12" />
					</svg>
					<div className="text-[14px] font-semibold text-[var(--c-ink)]">Create a custom sticker</div>
					<div className="text-[12px] text-[var(--c-ink-muted)]">Pick any GIF or image to save as a reusable sticker</div>
				</button>
			) : loading && displayItems.length === 0 ? (
				<div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
					{Array.from({ length: 8 }).map((_, i) => (
						<div key={i} className="aspect-square rounded-2xl bg-[var(--c-surface-2)] animate-pulse" />
					))}
				</div>
			) : (
				<div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-56 overflow-y-auto no-scrollbar">
					{displayItems.map((gif) => (
						<button
							key={gif.id}
							type="button"
							onClick={() => handleSendItem(gif)}
							onContextMenu={(e) => {
								e.preventDefault()
								hapticTap()
								void navigator.clipboard?.writeText(gif.url).catch(() => {})
							}}
							title="Tap to send, hold or right-click to copy link"
							className="relative aspect-square rounded-2xl overflow-hidden bg-[var(--c-bg)] group cursor-pointer"
						>
							<img
								src={gif.previewUrl}
								alt={gif.title}
								loading="lazy"
								className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
							/>
						</button>
					))}
				</div>
			)}
		</div>
	)
}
