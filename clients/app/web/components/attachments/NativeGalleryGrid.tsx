import { useCallback, useEffect, useRef, useState } from 'react'
import {
	hasGalleryPermission,
	loadNativeGallery,
	readNativeMediaAsFile,
	requestGalleryPermission,
	type NativeGalleryItem,
} from '../../../lib/gallery'
import { hapticTap } from '../../../lib/haptics'
import type { NativePermState, StagedAttachment } from './types'

const NATIVE_PAGE_SIZE = 48

interface NativeGalleryGridProps {
	stagedAttachments: StagedAttachment[]
	onChangeStaged: (next: StagedAttachment[]) => void
	onOpenPicker: () => void
	onStatusMsg: (msg: string | null) => void
}

export function NativeGalleryGrid({
	stagedAttachments,
	onChangeStaged,
	onOpenPicker,
	onStatusMsg,
}: NativeGalleryGridProps) {
	const [nativePerm, setNativePerm] = useState<NativePermState>(() =>
		hasGalleryPermission() ? 'granted' : 'checking'
	)
	const [nativeItems, setNativeItems] = useState<NativeGalleryItem[]>([])
	const [loadingNative, setLoadingNative] = useState(true)
	const [hasMoreNative, setHasMoreNative] = useState(false)
	const [openingNativeId, setOpeningNativeId] = useState<string | null>(null)
	const isMountedRef = useRef(true)

	useEffect(() => {
		isMountedRef.current = true
		return () => {
			isMountedRef.current = false
		}
	}, [])

	const fetchNativePage = useCallback(
		async (offset: number, append: boolean) => {
			setLoadingNative(true)
			onStatusMsg(null)
			try {
				const items = await loadNativeGallery(NATIVE_PAGE_SIZE, offset)
				if (!isMountedRef.current) return
				setNativePerm('granted')
				setNativeItems((prev) => (append ? [...prev, ...items] : items))
				setHasMoreNative(items.length >= NATIVE_PAGE_SIZE)
			} catch (err) {
				if (isMountedRef.current) {
					onStatusMsg(err instanceof Error ? err.message : 'Could not load device gallery')
				}
			} finally {
				if (isMountedRef.current) setLoadingNative(false)
			}
		},
		[onStatusMsg]
	)

	const triggerNativePermission = useCallback(async () => {
		setNativePerm('checking')
		setLoadingNative(true)
		onStatusMsg(null)
		const granted = await requestGalleryPermission()
		if (!isMountedRef.current) return
		if (granted) {
			setNativePerm('granted')
			await fetchNativePage(0, false)
		} else {
			setLoadingNative(false)
			setNativePerm('denied')
		}
	}, [fetchNativePage, onStatusMsg])

	useEffect(() => {
		if (hasGalleryPermission()) {
			void fetchNativePage(0, false)
		} else {
			void triggerNativePermission()
		}
	}, [fetchNativePage, triggerNativePermission])

	const toggleNativeItem = async (item: NativeGalleryItem) => {
		const exists = stagedAttachments.some((s) => s.id === item.id)
		if (exists) {
			hapticTap()
			onChangeStaged(stagedAttachments.filter((s) => s.id !== item.id))
			return
		}
		if (openingNativeId) return
		setOpeningNativeId(item.id)
		onStatusMsg(null)
		hapticTap()
		try {
			const file = await readNativeMediaAsFile(item)
			if (!isMountedRef.current) return
			const previewUrl = URL.createObjectURL(file)
			const staged: StagedAttachment = {
				id: item.id,
				file,
				previewUrl,
				kind: item.kind,
				rotation: 0,
				cropMode: 'original',
			}
			onChangeStaged([...stagedAttachments, staged])
		} catch (err) {
			if (isMountedRef.current) {
				onStatusMsg(err instanceof Error ? err.message : 'Failed to open media')
			}
		} finally {
			if (isMountedRef.current) setOpeningNativeId(null)
		}
	}

	const getSelectionIndex = (id: string) => stagedAttachments.findIndex((s) => s.id === id)

	return (
		<div className="h-full flex flex-col">
			{nativePerm === 'denied' ? (
				<div className="flex-1 min-h-[140px] w-full rounded-2xl bg-[var(--c-bg)] flex flex-col items-center justify-center gap-3 p-6 text-center">
					<span className="w-12 h-12 rounded-2xl bg-[var(--c-surface-2)] text-[var(--c-accent)] flex items-center justify-center">
						<svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
							<rect x="3" y="3" width="18" height="18" rx="3" />
							<circle cx="8.5" cy="8.5" r="1.5" />
							<path d="M21 15l-5-5L5 21" />
						</svg>
					</span>
					<div className="space-y-1 max-w-xs">
						<div className="text-[15px] font-semibold text-[var(--c-ink)]">Photo &amp; Video Access</div>
						<div className="text-[13px] text-[var(--c-ink-muted)]">
							Allow Concord to show your recent photos and videos right here.
						</div>
					</div>
					<button
						type="button"
						onClick={() => void triggerNativePermission()}
						className="mt-1 px-4 py-2.5 rounded-xl bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] text-[14px] font-semibold cursor-pointer transition"
					>
						Allow Photo &amp; Video Access
					</button>
				</div>
			) : nativePerm === 'checking' || (loadingNative && nativeItems.length === 0) ? (
				<div className="grid grid-cols-3 gap-1.5 pb-2">
					{Array.from({ length: 9 }).map((_, idx) => (
						<div key={idx} className="aspect-square rounded-xl bg-[var(--c-surface-2)] animate-pulse" />
					))}
				</div>
			) : nativeItems.length > 0 ? (
				<div className="space-y-2 pb-2">
					<div className="grid grid-cols-3 gap-1.5">
						{nativeItems.map((item) => {
							const selIdx = getSelectionIndex(item.id)
							const isSelected = selIdx >= 0
							const isOpening = openingNativeId === item.id
							return (
								<button
									key={item.id}
									type="button"
									disabled={Boolean(openingNativeId) && !isSelected}
									onClick={() => void toggleNativeItem(item)}
									className="aspect-square rounded-xl overflow-hidden bg-[var(--c-bg)] relative group cursor-pointer disabled:opacity-60"
								>
									{item.thumbnailDataUrl ? (
										<img
											src={item.thumbnailDataUrl}
											alt={item.filename}
											loading="lazy"
											className={`w-full h-full object-cover transition duration-200 ${
												isSelected ? 'scale-95 brightness-75' : 'group-hover:scale-105'
											}`}
										/>
									) : (
										<div className="w-full h-full flex items-center justify-center text-[var(--c-ink-muted)]">
											<svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
												<rect x="3" y="3" width="18" height="18" rx="3" />
												<circle cx="8.5" cy="8.5" r="1.5" />
												<path d="M21 15l-5-5L5 21" />
											</svg>
										</div>
									)}
									{isSelected && (
										<span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[var(--c-accent)] text-[var(--c-bg)] text-[12px] font-bold flex items-center justify-center shadow">
											{selIdx + 1}
										</span>
									)}
									{item.kind === 'video' && (
										<span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-lg bg-black/70 text-[var(--c-ink)] flex items-center justify-center">
											<svg className="w-3 h-3 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
												<path d="M6 4l15 8-15 8V4z" />
											</svg>
										</span>
									)}
									{isOpening && (
										<div className="absolute inset-0 bg-black/60 flex items-center justify-center">
											<span className="w-5 h-5 border-2 border-[var(--c-accent)] border-t-transparent rounded-full animate-spin" />
										</div>
									)}
								</button>
							)
						})}
					</div>
					{hasMoreNative && (
						<button
							type="button"
							disabled={loadingNative}
							onClick={() => void fetchNativePage(nativeItems.length, true)}
							className="w-full py-2.5 rounded-xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[13px] font-semibold text-[var(--c-ink)] disabled:opacity-50 cursor-pointer transition"
						>
							{loadingNative ? 'Loading…' : 'Load more'}
						</button>
					)}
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
						<div className="text-[15px] font-semibold text-[var(--c-ink)]">Browse Device Media</div>
						<div className="text-[13px] text-[var(--c-ink-muted)]">Select one or multiple photos &amp; videos</div>
					</div>
				</button>
			)}
		</div>
	)
}
