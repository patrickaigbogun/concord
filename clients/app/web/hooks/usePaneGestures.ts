import { useCallback, useRef, useState } from 'react'
import { shouldIgnorePaneSwipe } from '../../lib/mappers'

export type MobilePane = 'left' | 'center' | 'right'

const DIRECTION_LOCK_PX = 10
const COMMIT_PROGRESS_THRESHOLD = 0.28
const FLICK_VELOCITY_PX_PER_MS = 0.35

function getDrawerWidth(side: 'left' | 'right'): number {
	const vw = typeof window !== 'undefined' ? window.innerWidth : 390
	return side === 'left' ? Math.min(vw * 0.82, 320) : Math.min(vw * 0.84, 340)
}

/**
 * Three-pane spatial navigation for mobile: Realms (left), conversation (center),
 * shared media (right). Tracks horizontal finger movement 1:1 with smooth spring-out on release.
 */
export function usePaneGestures() {
	const [mobilePane, setMobilePane] = useState<MobilePane>('center')
	const [dragOffsetPx, setDragOffsetPx] = useState(0)
	const [isDragging, setIsDragging] = useState(false)

	const touchStateRef = useRef<{
		startX: number
		startY: number
		startTime: number
		lastX: number
		lastTime: number
		lockedAxis: 'none' | 'x' | 'y'
		basePane: MobilePane
	} | null>(null)

	const showCenter = useCallback(() => {
		setDragOffsetPx(0)
		setIsDragging(false)
		setMobilePane('center')
	}, [])

	const showRealms = useCallback(() => {
		setDragOffsetPx(0)
		setIsDragging(false)
		setMobilePane('left')
	}, [])

	const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
		if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
			touchStateRef.current = null
			return
		}
		if (e.touches.length !== 1 || shouldIgnorePaneSwipe(e.target, e.currentTarget)) {
			touchStateRef.current = null
			return
		}
		const t = e.touches[0]
		const now = performance.now()
		touchStateRef.current = {
			startX: t.clientX,
			startY: t.clientY,
			startTime: now,
			lastX: t.clientX,
			lastTime: now,
			lockedAxis: 'none',
			basePane: mobilePane,
		}
	}

	const onTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
		const st = touchStateRef.current
		if (!st || e.touches.length !== 1) return

		const t = e.touches[0]
		const dx = t.clientX - st.startX
		const dy = t.clientY - st.startY

		if (st.lockedAxis === 'none') {
			if (Math.abs(dx) < DIRECTION_LOCK_PX && Math.abs(dy) < DIRECTION_LOCK_PX) return
			if (Math.abs(dy) > Math.abs(dx) * 0.8) {
				st.lockedAxis = 'y'
				return
			}
			st.lockedAxis = 'x'
			setIsDragging(true)
		}

		if (st.lockedAxis !== 'x') return

		const leftW = getDrawerWidth('left')
		const rightW = getDrawerWidth('right')
		let clamped = dx

		if (st.basePane === 'center') {
			clamped = Math.max(-rightW, Math.min(leftW, dx))
		} else if (st.basePane === 'left') {
			// Already at +leftW; allow dragging left back to 0 (slight resistance if pulling further right)
			clamped = dx > 0 ? dx * 0.15 : Math.max(-leftW, dx)
		} else {
			// Already at -rightW; allow dragging right back to 0
			clamped = dx < 0 ? dx * 0.15 : Math.min(rightW, dx)
		}

		st.lastX = t.clientX
		st.lastTime = performance.now()
		setDragOffsetPx(clamped)
	}

	const finishTouch = (clientX: number) => {
		const st = touchStateRef.current
		touchStateRef.current = null
		if (!st) return

		if (st.lockedAxis !== 'x') {
			setDragOffsetPx(0)
			setIsDragging(false)
			return
		}

		const dx = clientX - st.startX
		const dt = Math.max(1, performance.now() - st.startTime)
		const velocity = dx / dt
		const leftW = getDrawerWidth('left')
		const rightW = getDrawerWidth('right')

		let nextPane: MobilePane = st.basePane
		if (st.basePane === 'center') {
			if (dx > leftW * COMMIT_PROGRESS_THRESHOLD || velocity > FLICK_VELOCITY_PX_PER_MS) {
				nextPane = 'left'
			} else if (dx < -rightW * COMMIT_PROGRESS_THRESHOLD || velocity < -FLICK_VELOCITY_PX_PER_MS) {
				nextPane = 'right'
			}
		} else if (st.basePane === 'left') {
			if (dx < -leftW * COMMIT_PROGRESS_THRESHOLD || velocity < -FLICK_VELOCITY_PX_PER_MS) {
				nextPane = 'center'
			}
		} else if (st.basePane === 'right') {
			if (dx > rightW * COMMIT_PROGRESS_THRESHOLD || velocity > FLICK_VELOCITY_PX_PER_MS) {
				nextPane = 'center'
			}
		}

		setIsDragging(false)
		setDragOffsetPx(0)
		setMobilePane(nextPane)
	}

	const onTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
		const t = e.changedTouches[0]
		finishTouch(t ? t.clientX : touchStateRef.current?.lastX ?? 0)
	}

	const onTouchCancel = () => {
		touchStateRef.current = null
		setIsDragging(false)
		setDragOffsetPx(0)
	}

	const leftW = getDrawerWidth('left')
	const rightW = getDrawerWidth('right')
	const baseTranslate =
		mobilePane === 'left' ? leftW : mobilePane === 'right' ? -rightW : 0
	const currentTranslateX = isDragging ? baseTranslate + dragOffsetPx : baseTranslate
	const leftOpenProgress = Math.max(0, Math.min(1, currentTranslateX / leftW))
	const rightOpenProgress = Math.max(0, Math.min(1, -currentTranslateX / rightW))

	return {
		mobilePane,
		isDragging,
		currentTranslateX,
		leftOpenProgress,
		rightOpenProgress,
		showCenter,
		showRealms,
		onTouchStart,
		onTouchMove,
		onTouchEnd,
		onTouchCancel,
	}
}

export type PaneGestures = ReturnType<typeof usePaneGestures>
