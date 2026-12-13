import { useEffect, useState } from 'react'

const STORAGE_KEY = 'concord_keyboard_height_v1'
const DEFAULT_KEYBOARD_HEIGHT = 310
const MIN_KEYBOARD_HEIGHT = 250
const MAX_KEYBOARD_HEIGHT = 440

function readSavedKeyboardHeight(): number {
	if (typeof window === 'undefined') return DEFAULT_KEYBOARD_HEIGHT
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY)
		const parsed = raw ? Number(raw) : NaN
		if (Number.isFinite(parsed) && parsed >= MIN_KEYBOARD_HEIGHT && parsed <= MAX_KEYBOARD_HEIGHT) {
			return Math.round(parsed)
		}
	} catch {}
	return DEFAULT_KEYBOARD_HEIGHT
}

/**
 * Tracks the native software keyboard height via VisualViewport so inline trays
 * (Media / Stickers) transform seamlessly inside the exact same bottom slot.
 */
export function useKeyboardHeight(): number {
	const [keyboardHeight, setKeyboardHeight] = useState<number>(readSavedKeyboardHeight)

	useEffect(() => {
		if (typeof window === 'undefined' || !window.visualViewport) return
		const vv = window.visualViewport
		let baselineHeight = Math.max(window.innerHeight, vv.height)

		const update = () => {
			if (vv.height > baselineHeight) {
				baselineHeight = vv.height
			}
			const delta = baselineHeight - vv.height
			if (delta >= 140) {
				const clamped = Math.round(Math.min(MAX_KEYBOARD_HEIGHT, Math.max(MIN_KEYBOARD_HEIGHT, delta)))
				setKeyboardHeight(clamped)
				try {
					window.localStorage.setItem(STORAGE_KEY, String(clamped))
				} catch {}
			}
		}

		vv.addEventListener('resize', update)
		return () => vv.removeEventListener('resize', update)
	}, [])

	return keyboardHeight
}
