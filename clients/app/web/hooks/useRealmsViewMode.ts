import { useState } from 'react'
import { VIEW_MODE_KEY } from '../../lib/mappers'
import type { RoomViewMode } from '../../lib/types'

function readStoredViewMode(): RoomViewMode {
	if (typeof window === 'undefined') return 'grid-visual'
	const saved = window.localStorage.getItem(VIEW_MODE_KEY)
	if (saved === 'grid-titled' || saved === 'grid-visual' || saved === 'list') return saved
	return 'grid-visual'
}

/** Persisted layout preference for the Realms grid. */
export function useRealmsViewMode() {
	const [viewMode, setViewMode] = useState<RoomViewMode>(readStoredViewMode)

	const changeViewMode = (mode: RoomViewMode) => {
		setViewMode(mode)
		window.localStorage.setItem(VIEW_MODE_KEY, mode)
	}

	return { viewMode, changeViewMode }
}
