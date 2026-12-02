import { useCallback, useEffect, useRef, useState } from 'react'
import { hapticTap } from './haptics'
import { uploadFile } from './storage'
import type { FileAsset } from './types'
import { isUuid } from './url'

const VOICE_LEVEL_BAR_COUNT = 18

export function formatVoiceSeconds(sec: number): string {
	const safe = Math.max(0, Math.floor(sec))
	const m = Math.floor(safe / 60)
	const s = safe % 60
	return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function pickSupportedAudioMime(): string | undefined {
	if (typeof MediaRecorder === 'undefined') return undefined
	const candidates = [
		'audio/webm;codecs=opus',
		'audio/webm',
		'audio/mp4',
		'audio/ogg;codecs=opus',
		'audio/ogg',
	]
	for (const mime of candidates) {
		if (MediaRecorder.isTypeSupported(mime)) return mime
	}
	return undefined
}

export function useVoiceRecorder({
	activeSpaceId,
	hasSession,
	onBeforeStart,
	onSendAsset,
	onError,
}: {
	activeSpaceId: string
	hasSession: boolean
	onBeforeStart?: () => void
	onSendAsset: (asset: FileAsset) => Promise<void> | void
	onError: (message: string) => void
}) {
	const [open, setOpen] = useState(false)
	const [isRecording, setIsRecording] = useState(false)
	const [isUploading, setIsUploading] = useState(false)
	const [seconds, setSeconds] = useState(0)
	const [levelBars, setLevelBars] = useState<number[]>(() =>
		Array(VOICE_LEVEL_BAR_COUNT).fill(18)
	)

	const recorderRef = useRef<MediaRecorder | null>(null)
	const streamRef = useRef<MediaStream | null>(null)
	const audioCtxRef = useRef<AudioContext | null>(null)
	const animFrameRef = useRef<number | null>(null)
	const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
	const startTimeRef = useRef<number>(0)
	const chunksRef = useRef<Blob[]>([])
	const actionRef = useRef<'send' | 'cancel'>('cancel')
	const startingRef = useRef(false)
	const isMountedRef = useRef(true)
	const objectUrlsRef = useRef<Set<string>>(new Set())

	const cleanupInternals = useCallback(() => {
		if (timerRef.current) {
			clearInterval(timerRef.current)
			timerRef.current = null
		}
		if (animFrameRef.current !== null) {
			cancelAnimationFrame(animFrameRef.current)
			animFrameRef.current = null
		}
		if (audioCtxRef.current) {
			void audioCtxRef.current.close().catch(() => {})
			audioCtxRef.current = null
		}
		if (streamRef.current) {
			streamRef.current.getTracks().forEach((t) => t.stop())
			streamRef.current = null
		}
	}, [])

	const cancel = useCallback(() => {
		actionRef.current = 'cancel'
		if (recorderRef.current && recorderRef.current.state !== 'inactive') {
			try {
				recorderRef.current.stop()
			} catch {
				// ignore
			}
		}
		cleanupInternals()
		chunksRef.current = []
		recorderRef.current = null
		setIsRecording(false)
		setOpen(false)
		setSeconds(0)
		setLevelBars(Array(VOICE_LEVEL_BAR_COUNT).fill(18))
	}, [cleanupInternals])

	useEffect(() => {
		isMountedRef.current = true
		return () => {
			isMountedRef.current = false
			if (recorderRef.current && recorderRef.current.state !== 'inactive') {
				actionRef.current = 'cancel'
				try {
					recorderRef.current.stop()
				} catch {
					// ignore
				}
			}
			cleanupInternals()
			objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u))
			objectUrlsRef.current.clear()
		}
	}, [cleanupInternals])

	const start = useCallback(async () => {
		if (isRecording || startingRef.current || isUploading) return
		if (
			typeof navigator === 'undefined' ||
			!navigator.mediaDevices?.getUserMedia ||
			typeof MediaRecorder === 'undefined'
		) {
			onError('Voice recording is not supported here')
			return
		}
		hapticTap()
		onBeforeStart?.()
		startingRef.current = true
		actionRef.current = 'cancel'
		const recordingSpaceId = activeSpaceId

		try {
			const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
			if (!isMountedRef.current) {
				stream.getTracks().forEach((t) => t.stop())
				return
			}
			streamRef.current = stream
			chunksRef.current = []
			const mimeType = pickSupportedAudioMime()
			const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
			recorderRef.current = recorder

			recorder.onerror = () => cancel()
			recorder.ondataavailable = (ev) => {
				if (ev.data.size > 0) chunksRef.current.push(ev.data)
			}

			recorder.onstop = async () => {
				const shouldSend = actionRef.current === 'send'
				const finalMime = recorder.mimeType || mimeType || 'audio/webm'
				const blob = new Blob(chunksRef.current, { type: finalMime })
				chunksRef.current = []
				recorderRef.current = null
				cleanupInternals()
				if (!isMountedRef.current) return
				setIsRecording(false)

				if (!shouldSend || blob.size === 0) {
					setOpen(false)
					setSeconds(0)
					setLevelBars(Array(VOICE_LEVEL_BAR_COUNT).fill(18))
					return
				}

				setIsUploading(true)
				let tempBlobUrl: string | null = null
				try {
					const ext = finalMime.includes('mp4')
						? 'm4a'
						: finalMime.includes('ogg')
							? 'ogg'
							: 'webm'
					const cleanMime = finalMime.split(';')[0] || `audio/${ext}`
					const audioFile = new File([blob], `voice-${Date.now()}.${ext}`, { type: cleanMime })
					const isLiveSignedIn = Boolean(hasSession && isUuid(recordingSpaceId))

					let asset: FileAsset
					try {
						const uploaded = await uploadFile(
							audioFile,
							isUuid(recordingSpaceId) ? recordingSpaceId : undefined
						)
						asset = {
							id: uploaded.id,
							spaceId: recordingSpaceId,
							filename: uploaded.filename,
							contentType: uploaded.content_type,
							sizeBytes: uploaded.size_bytes,
							url: uploaded.url,
							kind: 'audio',
							createdAt: 'Just now',
						}
					} catch (err) {
						if (isLiveSignedIn) {
							throw err instanceof Error ? err : new Error('Voice upload failed')
						}
						tempBlobUrl = URL.createObjectURL(blob)
						objectUrlsRef.current.add(tempBlobUrl)
						asset = {
							id: `local-${Date.now()}`,
							spaceId: recordingSpaceId,
							filename: audioFile.name,
							contentType: cleanMime,
							sizeBytes: audioFile.size,
							url: tempBlobUrl,
							kind: 'audio',
							createdAt: 'Just now',
						}
					}

					if (!isMountedRef.current) {
						if (tempBlobUrl) {
							objectUrlsRef.current.delete(tempBlobUrl)
							URL.revokeObjectURL(tempBlobUrl)
						}
						return
					}
					await onSendAsset(asset)
				} catch (err) {
					if (tempBlobUrl) {
						objectUrlsRef.current.delete(tempBlobUrl)
						URL.revokeObjectURL(tempBlobUrl)
					}
					onError(err instanceof Error ? err.message : 'Voice upload failed')
				} finally {
					if (isMountedRef.current) {
						setIsUploading(false)
						setOpen(false)
						setSeconds(0)
						setLevelBars(Array(VOICE_LEVEL_BAR_COUNT).fill(18))
					}
				}
			}

			try {
				const AudioCtx =
					window.AudioContext ||
					(window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
				const audioCtx = new AudioCtx()
				audioCtxRef.current = audioCtx
				const source = audioCtx.createMediaStreamSource(stream)
				const analyser = audioCtx.createAnalyser()
				analyser.fftSize = 64
				source.connect(analyser)
				const freqData = new Uint8Array(analyser.frequencyBinCount)
				const tick = () => {
					analyser.getByteFrequencyData(freqData)
					const bars: number[] = []
					const step = Math.max(1, Math.floor(freqData.length / VOICE_LEVEL_BAR_COUNT))
					for (let i = 0; i < VOICE_LEVEL_BAR_COUNT; i++) {
						const val = freqData[i * step] ?? 0
						bars.push(Math.max(16, Math.min(100, Math.round((val / 255) * 100))))
					}
					setLevelBars(bars)
					animFrameRef.current = requestAnimationFrame(tick)
				}
				animFrameRef.current = requestAnimationFrame(tick)
			} catch {
				// Fallback to static bars
			}

			startTimeRef.current = Date.now()
			setSeconds(0)
			setOpen(true)
			setIsRecording(true)
			recorder.start(200)
			timerRef.current = setInterval(() => {
				setSeconds(Math.floor((Date.now() - startTimeRef.current) / 1000))
			}, 250)
		} catch (err) {
			cleanupInternals()
			setIsRecording(false)
			setOpen(false)
			onError(err instanceof Error ? err.message : 'Microphone access denied')
		} finally {
			startingRef.current = false
		}
	}, [activeSpaceId, cancel, cleanupInternals, hasSession, isRecording, isUploading, onBeforeStart, onError, onSendAsset])

	const stopAndSend = useCallback(() => {
		hapticTap()
		actionRef.current = 'send'
		if (recorderRef.current && recorderRef.current.state !== 'inactive') {
			recorderRef.current.stop()
		} else {
			cancel()
		}
	}, [cancel])

	return {
		open,
		isRecording,
		isUploading,
		seconds,
		levelBars,
		start,
		cancel,
		stopAndSend,
	}
}
