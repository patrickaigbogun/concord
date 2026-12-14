import { useCallback, useEffect, useRef, useState } from 'react'

export function useAudioPreview() {
	const audioRef = useRef<HTMLAudioElement>(null)
	const [previewUrlPlaying, setPreviewUrlPlaying] = useState<string | null>(null)

	const stopPreview = useCallback(() => {
		const el = audioRef.current
		if (el) {
			el.pause()
			el.currentTime = 0
		}
		setPreviewUrlPlaying(null)
	}, [])

	const togglePreview = useCallback(
		(url: string) => {
			if (!url) return
			const el = audioRef.current
			if (!el) return

			if (previewUrlPlaying === url) {
				el.pause()
				setPreviewUrlPlaying(null)
				return
			}

			el.pause()
			el.src = url
			el.currentTime = 0
			el.play()
				.then(() => setPreviewUrlPlaying(url))
				.catch(() => setPreviewUrlPlaying(null))
		},
		[previewUrlPlaying]
	)

	useEffect(() => {
		const el = audioRef.current
		if (!el) return
		const clearPlaying = () => setPreviewUrlPlaying(null)
		el.addEventListener('ended', clearPlaying)
		el.addEventListener('error', clearPlaying)
		return () => {
			el.removeEventListener('ended', clearPlaying)
			el.removeEventListener('error', clearPlaying)
			el.pause()
		}
	}, [])

	return { audioRef, previewUrlPlaying, togglePreview, stopPreview }
}
