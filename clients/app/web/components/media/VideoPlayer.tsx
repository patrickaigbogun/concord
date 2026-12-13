import { useCallback, useEffect, useRef, useState } from 'react'
import { formatDuration } from './formatters'

const PLAYBACK_RATES = [1, 1.5, 2] as const
type PlaybackRate = (typeof PLAYBACK_RATES)[number]

export interface VideoPlayerProps {
	url: string
	filename?: string
	autoPlay?: boolean
	variant?: 'bubble' | 'modal'
}

export function VideoPlayer({
	url,
	filename,
	autoPlay = false,
	variant = 'bubble',
}: VideoPlayerProps) {
	const containerRef = useRef<HTMLDivElement | null>(null)
	const videoRef = useRef<HTMLVideoElement | null>(null)
	const timelineRef = useRef<HTMLDivElement | null>(null)
	const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	const scrubbingRef = useRef(false)

	const [playing, setPlaying] = useState(autoPlay)
	const [muted, setMuted] = useState(false)
	const [duration, setDuration] = useState(0)
	const [currentTime, setCurrentTime] = useState(0)
	const [bufferedEnd, setBufferedEnd] = useState(0)
	const [rate, setRate] = useState<PlaybackRate>(1)
	const [showControls, setShowControls] = useState(true)
	const [isFullscreen, setIsFullscreen] = useState(false)
	const [isScrubbing, setIsScrubbing] = useState(false)
	const [scrubTime, setScrubTime] = useState(0)
	const [scrubPercent, setScrubPercent] = useState(0)
	const [aspectRatio, setAspectRatio] = useState<number>(16 / 9)

	const clearHideTimer = useCallback(() => {
		if (hideTimerRef.current) {
			clearTimeout(hideTimerRef.current)
			hideTimerRef.current = null
		}
	}, [])

	const scheduleHideControls = useCallback(
		(currentlyPlaying: boolean) => {
			clearHideTimer()
			if (!currentlyPlaying) return
			hideTimerRef.current = setTimeout(() => {
				if (!scrubbingRef.current) {
					setShowControls(false)
				}
			}, 2600)
		},
		[clearHideTimer]
	)

	useEffect(() => {
		return () => clearHideTimer()
	}, [clearHideTimer])

	useEffect(() => {
		const onFsChange = () => {
			setIsFullscreen(document.fullscreenElement === containerRef.current)
		}
		document.addEventListener('fullscreenchange', onFsChange)
		return () => document.removeEventListener('fullscreenchange', onFsChange)
	}, [])

	const togglePlay = useCallback(
		(e?: React.MouseEvent) => {
			e?.stopPropagation()
			const el = videoRef.current
			if (!el) return
			if (el.paused) {
				el.playbackRate = rate
				void el.play().catch(() => {})
				setShowControls(true)
				scheduleHideControls(true)
			} else {
				el.pause()
				setShowControls(true)
				clearHideTimer()
			}
		},
		[rate, scheduleHideControls, clearHideTimer]
	)

	const handleSurfaceTap = (e: React.MouseEvent) => {
		e.stopPropagation()
		const el = videoRef.current
		if (!el) return
		if (el.paused) {
			togglePlay()
			return
		}
		if (showControls) {
			setShowControls(false)
			clearHideTimer()
		} else {
			setShowControls(true)
			scheduleHideControls(true)
		}
	}

	const toggleMute = (e: React.MouseEvent) => {
		e.stopPropagation()
		const el = videoRef.current
		if (!el) return
		el.muted = !el.muted
		setMuted(el.muted)
		scheduleHideControls(!el.paused)
	}

	const cycleRate = (e: React.MouseEvent) => {
		e.stopPropagation()
		const idx = PLAYBACK_RATES.indexOf(rate)
		const next = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length]
		setRate(next)
		if (videoRef.current) {
			videoRef.current.playbackRate = next
			scheduleHideControls(!videoRef.current.paused)
		}
	}

	const toggleFullscreen = async (e: React.MouseEvent) => {
		e.stopPropagation()
		const container = containerRef.current
		const video = videoRef.current
		if (!container || !video) return

		try {
			if (document.fullscreenElement === container) {
				await document.exitFullscreen()
			} else if (container.requestFullscreen) {
				await container.requestFullscreen()
			} else if ('webkitEnterFullscreen' in video) {
				;(video as HTMLVideoElement & { webkitEnterFullscreen?: () => void }).webkitEnterFullscreen?.()
			}
		} catch {
			// Fullscreen unavailable in this context
		}
		scheduleHideControls(!video.paused)
	}

	const updateScrubFromClientX = (clientX: number) => {
		const track = timelineRef.current
		if (!track || duration <= 0) return
		const rect = track.getBoundingClientRect()
		const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
		setScrubPercent(ratio * 100)
		setScrubTime(ratio * duration)
	}

	const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
		e.stopPropagation()
		if (duration <= 0) return
		scrubbingRef.current = true
		setIsScrubbing(true)
		clearHideTimer()
		try {
			e.currentTarget.setPointerCapture(e.pointerId)
		} catch {
			// ignore
		}
		updateScrubFromClientX(e.clientX)
	}

	const handleScrubPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
		if (!scrubbingRef.current) return
		e.stopPropagation()
		updateScrubFromClientX(e.clientX)
	}

	const handleScrubPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
		if (!scrubbingRef.current) return
		e.stopPropagation()
		scrubbingRef.current = false
		setIsScrubbing(false)
		try {
			if (e.currentTarget.hasPointerCapture(e.pointerId)) {
				e.currentTarget.releasePointerCapture(e.pointerId)
			}
		} catch {
			// ignore
		}

		const el = videoRef.current
		if (el && duration > 0) {
			const track = timelineRef.current
			let targetTime = scrubTime
			if (track) {
				const rect = track.getBoundingClientRect()
				const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
				targetTime = ratio * duration
			}
			el.currentTime = targetTime
			setCurrentTime(targetTime)
			scheduleHideControls(!el.paused)
		}
	}

	const progressPercent =
		duration > 0 ? (isScrubbing ? scrubPercent : (currentTime / duration) * 100) : 0
	const bufferedPercent = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0
	const displayedTime = isScrubbing ? scrubTime : currentTime

	const containerClass = isFullscreen
		? 'relative w-full h-full bg-[var(--c-bg)] overflow-hidden select-none flex items-center justify-center'
		: variant === 'modal'
			? 'relative w-full max-w-2xl max-h-[76dvh] rounded-2xl overflow-hidden bg-[var(--c-bg)] shadow-2xl select-none flex items-center justify-center'
			: 'relative w-full max-w-[340px] max-h-[380px] rounded-[18px] overflow-hidden bg-[var(--c-bg)] shadow-lg shadow-black/40 select-none cursor-pointer group'

	return (
		<div
			ref={containerRef}
			data-no-pane-swipe="true"
			onClick={handleSurfaceTap}
			style={
				!isFullscreen && variant === 'bubble'
					? { aspectRatio: String(Math.max(0.65, Math.min(2.1, aspectRatio))) }
					: undefined
			}
			className={containerClass}
		>
			<video
				ref={videoRef}
				src={url}
				autoPlay={autoPlay}
				playsInline
				preload="metadata"
				aria-label={filename || 'Video'}
				onLoadedMetadata={(e) => {
					const v = e.currentTarget
					if (v.videoWidth && v.videoHeight) {
						setAspectRatio(v.videoWidth / v.videoHeight)
					}
					if (Number.isFinite(v.duration)) setDuration(v.duration)
				}}
				onProgress={(e) => {
					const v = e.currentTarget
					if (v.buffered.length > 0) {
						setBufferedEnd(v.buffered.end(v.buffered.length - 1))
					}
				}}
				onTimeUpdate={(e) => {
					if (!scrubbingRef.current) {
						setCurrentTime(e.currentTarget.currentTime)
					}
				}}
				onPlay={() => {
					setPlaying(true)
					scheduleHideControls(true)
				}}
				onPause={() => {
					setPlaying(false)
					setShowControls(true)
					clearHideTimer()
				}}
				onEnded={() => {
					setPlaying(false)
					setCurrentTime(0)
					setShowControls(true)
					clearHideTimer()
				}}
				className={`w-full h-full ${
					isFullscreen || variant === 'modal'
						? 'max-h-[76dvh] object-contain'
						: 'object-cover'
				}`}
			/>

			{/* Centered Play / Pause Overlay */}
			{(!playing || showControls) && (
				<div
					className={`absolute inset-0 flex items-center justify-center pointer-events-none transition-opacity duration-200 ${
						!playing ? 'bg-black/25 opacity-100' : showControls ? 'opacity-100' : 'opacity-0'
					}`}
				>
					<button
						type="button"
						onClick={togglePlay}
						aria-label={playing ? 'Pause video' : 'Play video'}
						className="pointer-events-auto w-13 h-13 rounded-full bg-[var(--c-coffee-deep)]/85 hover:bg-[var(--c-coffee)] backdrop-blur-md text-[var(--c-accent)] flex items-center justify-center shadow-xl border border-[var(--c-accent)]/15 transition-transform active:scale-90 hover:scale-105 cursor-pointer"
					>
						{playing ? (
							<svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
								<rect x="6" y="4" width="4" height="16" rx="1.2" />
								<rect x="14" y="4" width="4" height="16" rx="1.2" />
							</svg>
						) : (
							<svg className="w-5 h-5 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
								<path d="M7 5.14v13.72a1 1 0 0 0 1.52.85l11.02-6.86a1 1 0 0 0 0-1.7L8.52 4.29A1 1 0 0 0 7 5.14z" />
							</svg>
						)}
					</button>
				</div>
			)}

			{/* Bottom Controls Bar */}
			<div
				onClick={(e) => e.stopPropagation()}
				className={`absolute inset-x-0 bottom-0 px-2.5 pt-6 pb-2 bg-gradient-to-t from-black/80 via-black/40 to-transparent transition-opacity duration-200 ${
					showControls || !playing || isScrubbing
						? 'opacity-100 pointer-events-auto'
						: 'opacity-0 pointer-events-none'
				}`}
			>
				{/* Interactive Scrub Bar */}
				<div
					ref={timelineRef}
					role="slider"
					aria-label="Video timeline"
					aria-valuemin={0}
					aria-valuemax={Math.round(duration)}
					aria-valuenow={Math.round(displayedTime)}
					tabIndex={0}
					onPointerDown={handleScrubPointerDown}
					onPointerMove={handleScrubPointerMove}
					onPointerUp={handleScrubPointerUp}
					onPointerCancel={handleScrubPointerUp}
					className="relative h-5 flex items-center cursor-pointer touch-none select-none"
				>
					<div className="relative w-full h-1.5 rounded-full bg-[var(--c-surface-3)] overflow-hidden">
						<div
							className="absolute inset-y-0 left-0 bg-[var(--c-accent)]/30 rounded-full"
							style={{ width: `${bufferedPercent}%` }}
						/>
						<div
							className="absolute inset-y-0 left-0 bg-[var(--c-accent)] rounded-full"
							style={{ width: `${progressPercent}%` }}
						/>
					</div>

					{/* Scrub Thumb */}
					<span
						style={{ left: `${progressPercent}%` }}
						className={`absolute -translate-x-1/2 rounded-full bg-[var(--c-accent)] shadow-md transition-transform ${
							isScrubbing ? 'w-3.5 h-3.5 scale-110' : 'w-2.5 h-2.5'
						}`}
					/>

					{/* Floating Scrub Time Pill */}
					{isScrubbing && (
						<div
							style={{ left: `${Math.max(14, Math.min(86, scrubPercent))}%` }}
							className="absolute bottom-6 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[var(--c-coffee-deep)]/95 text-[var(--c-ink)] text-[11px] font-bold tabular-nums shadow-lg pointer-events-none"
						>
							{formatDuration(scrubTime)}
						</div>
					)}
				</div>

				{/* Compact Controls Row */}
				<div className="flex items-center justify-between gap-2 mt-0.5">
					<span className="text-[11px] font-semibold text-[var(--c-ink)]/90 tabular-nums">
						{duration > 0
							? `${formatDuration(displayedTime)} / ${formatDuration(duration)}`
							: 'Video'}
					</span>

					<div className="flex items-center gap-1.5">
						{/* Playback Speed Pill */}
						<button
							type="button"
							onClick={cycleRate}
							aria-label={`Playback speed ${rate}x`}
							className="h-7 px-2 rounded-full bg-[var(--c-coffee-deep)]/80 hover:bg-[var(--c-coffee)] text-[11px] font-bold text-[var(--c-ink)] tabular-nums transition cursor-pointer"
						>
							{rate}x
						</button>

						{/* Mute Toggle */}
						<button
							type="button"
							onClick={toggleMute}
							aria-label={muted ? 'Unmute video' : 'Mute video'}
							className="w-7 h-7 rounded-full bg-[var(--c-coffee-deep)]/80 hover:bg-[var(--c-coffee)] text-[var(--c-ink)] flex items-center justify-center transition cursor-pointer"
						>
							{muted ? (
								<svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
									<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
									<line x1="23" y1="9" x2="17" y2="15" />
									<line x1="17" y1="9" x2="23" y2="15" />
								</svg>
							) : (
								<svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
									<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
									<path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
								</svg>
							)}
						</button>

						{/* Fullscreen Toggle */}
						<button
							type="button"
							onClick={toggleFullscreen}
							aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
							className="w-7 h-7 rounded-full bg-[var(--c-coffee-deep)]/80 hover:bg-[var(--c-coffee)] text-[var(--c-ink)] flex items-center justify-center transition cursor-pointer"
						>
							{isFullscreen ? (
								<svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
									<polyline points="4 14 10 14 10 20" />
									<polyline points="20 10 14 10 14 4" />
									<line x1="14" y1="10" x2="21" y2="3" />
									<line x1="3" y1="21" x2="10" y2="14" />
								</svg>
							) : (
								<svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
									<polyline points="15 3 21 3 21 9" />
									<polyline points="9 21 3 21 3 15" />
									<line x1="21" y1="3" x2="14" y2="10" />
									<line x1="3" y1="21" x2="10" y2="14" />
								</svg>
							)}
						</button>
					</div>
				</div>
			</div>

			{/* Subtle progress hairline when controls are hidden during playback */}
			{!showControls && playing && duration > 0 && (
				<div className="absolute inset-x-0 bottom-0 h-[3px] bg-[var(--c-surface-2)] pointer-events-none">
					<div
						className="h-full bg-[var(--c-accent)] transition-[width] duration-150"
						style={{ width: `${progressPercent}%` }}
					/>
				</div>
			)}
		</div>
	)
}
