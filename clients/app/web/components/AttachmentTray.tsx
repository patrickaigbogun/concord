import { useEffect, useRef, useState } from 'react'
import { hasNativeGallery } from '../../lib/gallery'
import { hapticTap } from '../../lib/haptics'
import { AttachmentQuickActions, DeviceGalleryGrid } from './attachments/DeviceGalleryGrid'
import { createDeviceGalleryItems, createStagedDocument, toStagedAttachment } from './attachments/imageOptimize'
import { NativeGalleryGrid } from './attachments/NativeGalleryGrid'
import type { DeviceGalleryItem, StagedAttachment } from './attachments/types'

export { optimizeImageToWebP, uploadStagedAttachment } from './attachments/imageOptimize'
export type { CropMode, DeviceGalleryItem, StagedAttachment } from './attachments/types'

interface AttachmentTrayProps {
	spaceId: string
	keyboardHeight: number
	galleryItems: DeviceGalleryItem[]
	stagedAttachments: StagedAttachment[]
	onChangeStaged: (next: StagedAttachment[]) => void
	onAddGalleryItems: (items: DeviceGalleryItem[]) => void
	onClose: () => void
}

export function AttachmentTray({
	keyboardHeight,
	galleryItems,
	stagedAttachments,
	onChangeStaged,
	onAddGalleryItems,
	onClose,
}: AttachmentTrayProps) {
	const [expanded, setExpanded] = useState(false)
	const [statusMsg, setStatusMsg] = useState<string | null>(null)
	const dragStartYRef = useRef<number | null>(null)
	const bodyDragStartYRef = useRef<number | null>(null)
	const bodyStartedAtTopRef = useRef(false)
	const scrollBodyRef = useRef<HTMLDivElement>(null)

	const galleryInputRef = useRef<HTMLInputElement>(null)
	const cameraInputRef = useRef<HTMLInputElement>(null)
	const docInputRef = useRef<HTMLInputElement>(null)
	const isNative = hasNativeGallery()

	// Close media drawer on Escape key
	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				e.preventDefault()
				onClose()
			}
		}
		window.addEventListener('keydown', onKeyDown)
		return () => window.removeEventListener('keydown', onKeyDown)
	}, [onClose])

	const toggleGalleryItem = (item: DeviceGalleryItem) => {
		hapticTap()
		setStatusMsg(null)
		const exists = stagedAttachments.some((s) => s.id === item.id)
		onChangeStaged(
			exists
				? stagedAttachments.filter((s) => s.id !== item.id)
				: [...stagedAttachments, toStagedAttachment(item)]
		)
	}

	const handlePickDeviceMedia = (e: React.ChangeEvent<HTMLInputElement>) => {
		const files = Array.from(e.target.files || [])
		e.target.value = ''
		if (files.length === 0) return
		const newItems = createDeviceGalleryItems(files)
		onAddGalleryItems(newItems)
		onChangeStaged([...stagedAttachments, ...newItems.map(toStagedAttachment)])
		setExpanded(true)
	}

	const handlePickDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0]
		e.target.value = ''
		if (!file) return
		onChangeStaged([await createStagedDocument(file)])
	}

	const onHandleTouchStart = (e: React.TouchEvent) => {
		dragStartYRef.current = e.touches[0].clientY
	}

	const onHandleTouchEnd = (e: React.TouchEvent) => {
		if (dragStartYRef.current === null) return
		const dy = e.changedTouches[0].clientY - dragStartYRef.current
		dragStartYRef.current = null
		if (dy < -28) {
			hapticTap()
			setExpanded(true)
		} else if (dy > 32) {
			hapticTap()
			if (expanded) setExpanded(false)
			else onClose()
		}
	}

	const onBodyTouchStart = (e: React.TouchEvent) => {
		bodyDragStartYRef.current = e.touches[0].clientY
		bodyStartedAtTopRef.current = (scrollBodyRef.current?.scrollTop ?? 0) <= 2
	}

	const onBodyTouchEnd = (e: React.TouchEvent) => {
		if (bodyDragStartYRef.current === null) return
		const dy = e.changedTouches[0].clientY - bodyDragStartYRef.current
		const startedAtTop = bodyStartedAtTopRef.current
		bodyDragStartYRef.current = null
		bodyStartedAtTopRef.current = false
		if (!expanded && dy < -36) {
			hapticTap()
			setExpanded(true)
		} else if (startedAtTop && dy > 44) {
			hapticTap()
			if (expanded) setExpanded(false)
			else onClose()
		}
	}

	return (
		<div
			data-no-pane-swipe="true"
			style={{ height: expanded ? '78dvh' : `${keyboardHeight}px` }}
			className="bg-[var(--c-chrome)] rounded-t-3xl flex flex-col select-none transition-[height] duration-200 ease-out shrink-0"
		>
			{/* Hidden OS Pickers */}
			<input ref={galleryInputRef} type="file" accept="image/*,video/*" multiple onChange={handlePickDeviceMedia} className="hidden" />
			<input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handlePickDeviceMedia} className="hidden" />
			<input ref={docInputRef} type="file" accept=".pdf,.md,.txt,.json,.csv,.ts,.tsx,.js,.py,.go,.rs,.ex,.doc,.docx" onChange={handlePickDoc} className="hidden" />

			{/* Swipeable Drawer Handle (swipe down or tap input bar to dismiss) */}
			<div
				onTouchStart={onHandleTouchStart}
				onTouchEnd={onHandleTouchEnd}
				className="pt-2.5 pb-2 px-4 flex items-center justify-center shrink-0"
			>
				<button
					type="button"
					aria-label={expanded ? 'Collapse media drawer' : 'Expand media drawer'}
					onClick={() => {
						hapticTap()
						setExpanded((v) => !v)
					}}
					className="py-1 px-4 flex items-center justify-center cursor-pointer"
				>
					<span className="w-11 h-1.5 rounded-full bg-[var(--c-ink-body)]/20" />
				</button>
			</div>

			{/* Scrollable Multi-Select Gallery Body */}
			<div
				ref={scrollBodyRef}
				onTouchStart={onBodyTouchStart}
				onTouchEnd={onBodyTouchEnd}
				className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3.5 pb-2"
			>
				{isNative ? (
					<NativeGalleryGrid
						stagedAttachments={stagedAttachments}
						onChangeStaged={onChangeStaged}
						onOpenPicker={() => galleryInputRef.current?.click()}
						onStatusMsg={setStatusMsg}
					/>
				) : (
					<DeviceGalleryGrid
						galleryItems={galleryItems}
						stagedAttachments={stagedAttachments}
						onToggleItem={toggleGalleryItem}
						onOpenPicker={() => galleryInputRef.current?.click()}
					/>
				)}

				{statusMsg && (
					<div className="mt-2 rounded-xl bg-red-500/15 px-3.5 py-2 text-[13px] text-red-300">
						{statusMsg}
					</div>
				)}
			</div>

			{/* Bottom Action Row (Gallery | File | Camera) */}
			<AttachmentQuickActions
				onPickGallery={() => galleryInputRef.current?.click()}
				onPickFile={() => docInputRef.current?.click()}
				onPickCamera={() => cameraInputRef.current?.click()}
			/>
		</div>
	)
}
