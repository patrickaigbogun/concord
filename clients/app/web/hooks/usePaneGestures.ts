import { useCallback, useRef, useState } from 'react'
import { shouldIgnorePaneSwipe } from '../../lib/mappers'

export type MobilePane = 'left' | 'center' | 'right'

const SWIPE_MIN_DISTANCE = 70
const SWIPE_MAX_VERTICAL_RATIO = 0.5

/**
 * Three-pane spatial navigation for mobile: Realms (left), conversation (center),
 * shared media (right). Horizontal swipes move between adjacent panes.
 */
export function usePaneGestures() {
	const [mobilePane, setMobilePane] = useState<MobilePane>('center')
	const touchStartRef = useRef<{ x: number; y: number } | null>(null)

	const showCenter = useCallback(() => setMobilePane('center'), [])
	const showRealms = useCallback(() => setMobilePane('left'), [])

	const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
		if (shouldIgnorePaneSwipe(e.target, e.currentTarget)) {
			touchStartRef.current = null
			return
		}
		const t = e.touches[0]
		touchStartRef.current = { x: t.clientX, y: t.clientY }
	}

	const onTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
		const start = touchStartRef.current
		if (!start) return
		const t = e.changedTouches[0]
		const dx = t.clientX - start.x
		const dy = t.clientY - start.y
		touchStartRef.current = null

		if (Math.abs(dx) < SWIPE_MIN_DISTANCE || Math.abs(dy) > Math.abs(dx) * SWIPE_MAX_VERTICAL_RATIO) return

		if (dx > 0) {
			if (mobilePane === 'right') setMobilePane('center')
			else if (mobilePane === 'center') setMobilePane('left')
		} else {
			if (mobilePane === 'left') setMobilePane('center')
			else if (mobilePane === 'center') setMobilePane('right')
		}
	}

	return { mobilePane, showCenter, showRealms, onTouchStart, onTouchEnd }
}

export type PaneGestures = ReturnType<typeof usePaneGestures>
