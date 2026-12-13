import { useEffect, useState } from 'react'
import { hapticTap } from '../../../lib/haptics'

const DISMISS_STORAGE_KEY = 'concord_tips_dismissed_v1'
const ROTATE_INTERVAL_MS = 9000

export const QUICK_TIPS = [
	'Type :emoji (like :fire or :water) for animated reactions',
	'Swipe from the edge to glide between Realms & Spaces',
	'Long-press any message to reply, edit, or react',
	'Tap Media or Stickers to swap right into the keyboard slot',
] as const

interface QuickTipsBannerProps {
	className?: string
}

export function QuickTipsBanner({ className = '' }: QuickTipsBannerProps) {
	const [visible, setVisible] = useState(false)
	const [tipIndex, setTipIndex] = useState(0)
	const [paused, setPaused] = useState(false)

	useEffect(() => {
		try {
			const dismissed = window.localStorage.getItem(DISMISS_STORAGE_KEY)
			if (!dismissed) {
				setVisible(true)
			}
		} catch {
			setVisible(true)
		}
	}, [])

	useEffect(() => {
		if (!visible || paused) return
		if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
			return
		}
		const timer = window.setInterval(() => {
			setTipIndex((prev) => (prev + 1) % QUICK_TIPS.length)
		}, ROTATE_INTERVAL_MS)
		return () => window.clearInterval(timer)
	}, [visible, paused])

	if (!visible) return null

	const handleNextTip = () => {
		hapticTap()
		setTipIndex((prev) => (prev + 1) % QUICK_TIPS.length)
	}

	const handleDismiss = () => {
		hapticTap()
		setVisible(false)
		try {
			window.localStorage.setItem(DISMISS_STORAGE_KEY, '1')
		} catch {
			// Ignore storage errors in private/restricted environments
		}
	}

	return (
		<div
			onMouseEnter={() => setPaused(true)}
			onMouseLeave={() => setPaused(false)}
			className={`flex items-center gap-2 rounded-2xl bg-[var(--c-surface-1)] border border-[var(--c-surface-2)] px-3 py-2 text-[12.5px] text-[var(--c-ink-muted)] ${className}`}
			role="region"
			aria-label="Quick tip"
		>
			<span
				aria-hidden="true"
				className="w-5 h-5 rounded-full bg-[var(--c-coffee)] text-[var(--c-accent)] flex items-center justify-center shrink-0"
			>
				<svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
					<path d="M9 18h6" />
					<path d="M10 22h4" />
					<path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" />
				</svg>
			</span>

			<button
				type="button"
				onClick={handleNextTip}
				title="Next tip"
				className="flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer group focus:outline-none"
			>
				<span className="truncate text-[var(--c-ink-body)] group-hover:text-[var(--c-ink)] transition-colors">
					{QUICK_TIPS[tipIndex]}
				</span>
				<span
					aria-hidden="true"
					className="hidden sm:inline-flex items-center gap-1 shrink-0 ml-auto pr-1"
				>
					{QUICK_TIPS.map((_, idx) => (
						<span
							key={idx}
							className={`h-1 rounded-full transition-all duration-300 ${
								idx === tipIndex
									? 'w-3 bg-[var(--c-accent)]'
									: 'w-1 bg-[var(--c-surface-3)]'
							}`}
						/>
					))}
				</span>
			</button>

			<button
				type="button"
				onClick={handleDismiss}
				aria-label="Dismiss tip"
				title="Dismiss tip"
				className="w-6 h-6 rounded-full hover:bg-[var(--c-surface-2)] text-[var(--c-ink-muted)] hover:text-[var(--c-ink)] flex items-center justify-center transition cursor-pointer shrink-0"
			>
				<svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
					<line x1="18" y1="6" x2="6" y2="18" />
					<line x1="6" y1="6" x2="18" y2="18" />
				</svg>
			</button>
		</div>
	)
}
