import { useEffect, useMemo, useRef, useState } from 'react'
import type { FileAsset } from '../../../lib/types'
import { formatDuration } from './formatters'

/** Deterministic organic waveform heights (0.18..1.0) seeded by string */
function generateWaveformBars(seedStr: string, count = 36): number[] {
	let h = 2166136261
	for (let i = 0; i < seedStr.length; i++) {
		h ^= seedStr.charCodeAt(i)
		h = Math.imul(h, 16777619)
	}
	const bars: number[] = []
	for (let i = 0; i < count; i++) {
		h ^= h << 13
		h ^= h >>> 17
		h ^= h << 5
		const raw = ((h >>> 0) % 1000) / 1000
		// Envelope so ends taper slightly like natural speech
		const pos = i / (count - 1)
		const env = 0.55 + 0.45 * Math.sin(pos * Math.PI)
		bars.push(Math.max(0.18, Math.min(1, (0.22 + raw * 0.78) * env)))
	}
	return bars
}

export function VoiceNotePlayer({
	asset,
	url,
	isSelf,
}: {
	asset: FileAsset
	url: string
	isSelf?: boolean
}) {
	const audioRef = useRef<HTMLAudioElement | null>(null)
	const waveformRef = useRef<HTMLDivElement | null>(null)
	const scrubbingRef = useRef(false)
	const [playing, setPlaying] = useState(false)
	const [currentTime, setCurrentTime] = useState(0)
	const [duration, setDuration] = useState(0)
	const [rate, setRate] = useState<0.5 | 1 | 1.5 | 2>(1)
	const SPEED_STEPS: (0.5 | 1 | 1.5 | 2)[] = [0.5, 1, 1.5, 2]

	const bars = useMemo(
		() => generateWaveformBars(`${asset.id}-${asset.filename}`, 34),
		[asset.id, asset.filename]
	)

	useEffect(() => {
		const el = audioRef.current
		if (!el) return
		const onLoaded = () => {
			if (Number.isFinite(el.duration) && el.duration > 0) setDuration(el.duration)
		}
		const onTime = () => setCurrentTime(el.currentTime)
		const onEnded = () => {
			setPlaying(false)
			setCurrentTime(0)
		}
		const onPause = () => setPlaying(false)
		const onPlay = () => setPlaying(true)

		el.addEventListener('loadedmetadata', onLoaded)
		el.addEventListener('durationchange', onLoaded)
		el.addEventListener('timeupdate', onTime)
		el.addEventListener('ended', onEnded)
		el.addEventListener('pause', onPause)
		el.addEventListener('play', onPlay)
		return () => {
			el.removeEventListener('loadedmetadata', onLoaded)
			el.removeEventListener('durationchange', onLoaded)
			el.removeEventListener('timeupdate', onTime)
			el.removeEventListener('ended', onEnded)
			el.removeEventListener('pause', onPause)
			el.removeEventListener('play', onPlay)
		}
	}, [])

	const togglePlay = (e: React.MouseEvent) => {
		e.stopPropagation()
		const el = audioRef.current
		if (!el) return
		if (playing) {
			el.pause()
		} else {
			el.playbackRate = rate
			void el.play().catch(() => {})
		}
	}

	const selectRate = (next: 0.5 | 1 | 1.5 | 2, e: React.MouseEvent) => {
		e.stopPropagation()
		setRate(next)
		if (audioRef.current) audioRef.current.playbackRate = next
	}

	const scrubToClientX = (clientX: number) => {
		const el = audioRef.current
		const box = waveformRef.current
		if (!el || !box || !duration) return
		const rect = box.getBoundingClientRect()
		const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
		el.currentTime = ratio * duration
		setCurrentTime(el.currentTime)
	}

	const handleWaveformPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
		e.stopPropagation()
		scrubbingRef.current = true
		e.currentTarget.setPointerCapture(e.pointerId)
		scrubToClientX(e.clientX)
	}

	const handleWaveformPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
		if (!scrubbingRef.current) return
		e.stopPropagation()
		scrubToClientX(e.clientX)
	}

	const handleWaveformPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
		if (!scrubbingRef.current) return
		e.stopPropagation()
		scrubbingRef.current = false
		if (e.currentTarget.hasPointerCapture(e.pointerId)) {
			e.currentTarget.releasePointerCapture(e.pointerId)
		}
	}

	const progress = duration > 0 ? currentTime / duration : 0

	return (
		<div
			data-no-pane-swipe="true"
			className={`min-w-[245px] sm:min-w-[280px] max-w-full flex flex-col gap-2 py-1 ${
				isSelf ? 'text-[var(--c-ink)]' : 'text-[var(--c-ink-body)]'
			}`}
		>
			<audio ref={audioRef} src={url} preload="metadata" className="hidden" />

			<div className="flex items-center gap-3">
				<button
					type="button"
					onClick={togglePlay}
					aria-label={playing ? 'Pause' : 'Play'}
					className="w-10 h-10 rounded-full bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] flex items-center justify-center shrink-0 transition cursor-pointer shadow-md shadow-black/30"
				>
					{playing ? (
						<svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
							<rect x="6" y="4" width="4" height="16" rx="1.2" />
							<rect x="14" y="4" width="4" height="16" rx="1.2" />
						</svg>
					) : (
						<svg className="w-4 h-4 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
							<path d="M7 5.14v13.72a1 1 0 0 0 1.52.85l11.02-6.86a1 1 0 0 0 0-1.7L8.52 4.29A1 1 0 0 0 7 5.14z" />
						</svg>
					)}
				</button>

				<div className="flex-1 min-w-0 flex flex-col gap-1">
					<div
						ref={waveformRef}
						onPointerDown={handleWaveformPointerDown}
						onPointerMove={handleWaveformPointerMove}
						onPointerUp={handleWaveformPointerUp}
						onPointerCancel={handleWaveformPointerUp}
						role="slider"
						aria-label="Audio waveform"
						aria-valuemin={0}
						aria-valuemax={Math.round(duration)}
						aria-valuenow={Math.round(currentTime)}
						tabIndex={0}
						className="h-9 flex items-center gap-[2.5px] cursor-pointer select-none touch-none"
					>
						{bars.map((amp, idx) => {
							const barRatio = (idx + 0.5) / bars.length
							const filled = barRatio <= progress
							return (
								<span
									key={idx}
									style={{ height: `${Math.round(amp * 100)}%` }}
									className={`flex-1 rounded-full transition-colors duration-75 ${
										filled ? 'bg-[var(--c-accent)]' : 'bg-[var(--c-accent)]/28'
									}`}
								/>
							)
						})}
					</div>

					<div className="flex items-center justify-between text-[11px] text-[var(--c-ink-muted)] tabular-nums leading-none">
						<span>{formatDuration(currentTime)}</span>
						<span>{formatDuration(duration)}</span>
					</div>
				</div>
			</div>

			{/* Stepped Playback Speed Dial Bar */}
			<div className="grid grid-cols-4 gap-1 rounded-xl bg-black/25 p-1">
				{SPEED_STEPS.map((step) => {
					const active = rate === step
					return (
						<button
							key={step}
							type="button"
							onClick={(e) => selectRate(step, e)}
							className={`py-1 rounded-lg text-[11px] font-bold tabular-nums transition cursor-pointer ${
								active
									? 'bg-[var(--c-accent)] text-[var(--c-bg)]'
									: 'text-[var(--c-ink-muted)] hover:text-[var(--c-ink)]'
							}`}
						>
							{step}x
						</button>
					)
				})}
			</div>
		</div>
	)
}
