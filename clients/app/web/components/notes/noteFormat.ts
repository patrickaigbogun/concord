import type { RealmNote } from '../../../lib/types'

export type RealmNoteDraft = RealmNote & {
	audioArtworkUrl?: string
	audioExternalUrl?: string
}

export interface SelectedAudio {
	title: string
	artist?: string
	url: string
	artworkUrl?: string
	externalUrl?: string
	source: 'itunes' | 'upload' | 'local'
}

export type AudioTab = 'search' | 'upload'

export const ACCEPTED_AUDIO_EXTENSIONS = '.mp3,.m4a,.wav,.ogg,.webm'
export const MAX_NOTE_LENGTH = 180

export function formatDuration(sec?: number): string {
	if (!sec || !Number.isFinite(sec)) return ''
	const m = Math.floor(sec / 60)
	const s = Math.floor(sec % 60)
	return `${m}:${s.toString().padStart(2, '0')}`
}

export function stripExtension(filename: string): string {
	return filename.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || filename
}

export function isSupportedAudioFile(file: File): boolean {
	return file.type.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|webm)$/i.test(file.name)
}

export function initialAudioFromNote(currentNote?: RealmNoteDraft): SelectedAudio | null {
	if (!currentNote?.audioUrl && !currentNote?.audioTitle) return null
	return {
		title: currentNote.audioTitle || 'Audio',
		artist: currentNote.audioArtist,
		url: currentNote.audioUrl || '',
		artworkUrl: currentNote.audioArtworkUrl,
		externalUrl: currentNote.audioExternalUrl,
		source: currentNote.audioArtworkUrl ? 'itunes' : 'upload',
	}
}

export function buildNoteDraft(
	text: string,
	curatorName: string,
	selectedAudio: SelectedAudio | null
): RealmNoteDraft {
	const nextNote: RealmNoteDraft = {
		text,
		curatorName,
		updatedAt: 'just now',
	}

	if (selectedAudio && (selectedAudio.url || selectedAudio.title)) {
		nextNote.audioTitle = selectedAudio.title.trim() || 'Audio'
		if (selectedAudio.artist?.trim()) {
			nextNote.audioArtist = selectedAudio.artist.trim()
		}
		if (selectedAudio.url) {
			nextNote.audioUrl = selectedAudio.url
		}
		if (selectedAudio.artworkUrl) {
			nextNote.audioArtworkUrl = selectedAudio.artworkUrl
		}
		if (selectedAudio.externalUrl) {
			nextNote.audioExternalUrl = selectedAudio.externalUrl
		}
	}

	return nextNote
}
