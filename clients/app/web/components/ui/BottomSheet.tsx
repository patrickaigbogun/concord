import { useEffect, useRef, useState, type ReactNode } from 'react'
import { hapticTap } from '../../../lib/haptics'

interface BottomSheetProps {
	children: ReactNode
	onClose: () => void
	/** Optional centered header title inside the drag-handle area */
	title?: string
	/** Height class on mobile (e.g. 'h-[48vh] min-h-[350px] max-h-[60vh]' or 'h-[84dvh]') */
	heightClassName?: string
	/** Max width on desktop */
	maxWidthClassName?: string
	/** Backdrop padding on desktop */
	className?: string
}

/**
 * Shared swipe-to-dismiss bottom sheet on mobile, centered modal on desktop.
 * Uses Concord's OKLCH chrome surface with a top drag handle and Escape dismissal.
 */
export function BottomSheet({
	children,
	onClose,
	title,
	heightClassName = 'h-[84dvh] sm:h-auto sm:max-h-[84vh]',
	maxWidthClassName = 'sm:max-w-lg',
	className = '',
}: BottomSheetProps) {
	const dragStartYRef = useRef<number | null>(null)
	const [dragOffsetY, setDragOffsetY] = useState(0)

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') onClose()
		}
		window.addEventListener('keydown', onKey)
		return () => window.removeEventListener('keydown', onKey)
	}, [onClose])

	const handleTouchStart = (e: React.TouchEvent) => {
		dragStartYRef.current = e.touches[0].clientY
	}

	const handleTouchMove = (e: React.TouchEvent) => {
		if (dragStartYRef.current === null) return
		const dy = e.touches[0].clientY - dragStartYRef.current
		if (dy > 0) setDragOffsetY(dy)
	}

	const handleTouchEnd = () => {
		if (dragOffsetY > 80) {
			hapticTap()
			onClose()
		}
		setDragOffsetY(0)
		dragStartYRef.current = null
	}

	return (
		<div
			onClick={onClose}
			className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
		>
			<div
				onClick={(e) => e.stopPropagation()}
				style={{
					transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : undefined,
				}}
				className={`relative w-full ${maxWidthClassName} ${heightClassName} rounded-t-[26px] sm:rounded-3xl bg-[var(--c-chrome)] shadow-[0_-18px_48px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden ${
					dragOffsetY > 0 ? '' : 'transition-transform duration-200 ease-out'
				} ${className}`}
			>
				<div
					onTouchStart={handleTouchStart}
					onTouchMove={handleTouchMove}
					onTouchEnd={handleTouchEnd}
					className="pt-3 pb-1.5 flex flex-col items-center shrink-0 cursor-grab active:cursor-grabbing"
				>
					<span className="w-10 h-1 rounded-full bg-[var(--c-ink-body)]/20 mb-2" />
					{title && (
						<h2 className="text-[17px] font-bold tracking-tight text-[var(--c-ink)] font-heading text-center px-5 truncate max-w-full">
							{title}
						</h2>
					)}
				</div>
				{children}
			</div>
		</div>
	)
}
