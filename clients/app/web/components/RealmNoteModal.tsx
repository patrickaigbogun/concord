import { useEffect, useState } from 'react'
import type { MusicTrack } from '../../lib/music'
import { Button } from './reuse'
import { NoteAudioPreviewCard } from './notes/NoteAudioPreviewCard'
import { NoteAudioUpload } from './notes/NoteAudioUpload'
import { NoteModalHeader, NoteTextInput } from './notes/NoteEditor'
import {
	buildNoteDraft,
	initialAudioFromNote,
	type AudioTab,
	type RealmNoteDraft,
	type SelectedAudio,
} from './notes/noteFormat'
import { NoteSongSearch } from './notes/NoteSongSearch'
import { useAudioPreview } from './notes/useAudioPreview'

export type { RealmNoteDraft } from './notes/noteFormat'

interface RealmNoteModalProps {
	currentNote?: RealmNoteDraft
	curatorName: string
	onSave: (note: RealmNoteDraft) => void
	onClose: () => void
}

export function RealmNoteModal({
	currentNote,
	curatorName,
	onSave,
	onClose,
}: RealmNoteModalProps) {
	const [text, setText] = useState(currentNote?.text ?? '')
	const [activeTab, setActiveTab] = useState<AudioTab>('search')
	const [selectedAudio, setSelectedAudio] = useState<SelectedAudio | null>(() =>
		initialAudioFromNote(currentNote)
	)
	const [uploading, setUploading] = useState(false)
	const [uploadNotice, setUploadNotice] = useState<string | null>(null)
	const [uploadError, setUploadError] = useState<string | null>(null)
	const { audioRef, previewUrlPlaying, togglePreview, stopPreview } = useAudioPreview()

	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				stopPreview()
				onClose()
			}
		}
		window.addEventListener('keydown', onKeyDown)
		return () => window.removeEventListener('keydown', onKeyDown)
	}, [onClose, stopPreview])

	const handleSelectTrack = (track: MusicTrack) => {
		setSelectedAudio({
			title: track.title,
			artist: track.artist,
			url: track.previewUrl,
			artworkUrl: track.artworkUrl,
			externalUrl: track.externalUrl,
			source: 'itunes',
		})
		setUploadNotice(null)
		setUploadError(null)
	}

	const handleClearAudio = () => {
		stopPreview()
		setSelectedAudio(null)
		setUploadNotice(null)
		setUploadError(null)
	}

	const handleClose = () => {
		stopPreview()
		onClose()
	}

	const handleSave = () => {
		const trimmedText = text.trim()
		if (!trimmedText) return
		stopPreview()
		onSave(buildNoteDraft(trimmedText, curatorName, selectedAudio))
	}

	return (
		<div
			className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
			onClick={(e) => {
				if (e.target === e.currentTarget) handleClose()
			}}
		>
			<audio ref={audioRef} preload="none" />

			<div className="w-full sm:max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[var(--c-chrome)] border shadow-2xl overflow-hidden">
				<NoteModalHeader onClose={handleClose} />

				<div className="p-5 space-y-4 overflow-y-auto no-scrollbar">
					<NoteTextInput text={text} onChange={setText} />

					{selectedAudio && (
						<NoteAudioPreviewCard
							audio={selectedAudio}
							isPlaying={previewUrlPlaying === selectedAudio.url}
							onTogglePreview={togglePreview}
							onClear={handleClearAudio}
						/>
					)}

					<div className="space-y-3">
						<div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--c-surface-2)] border">
							{(['search', 'upload'] as const).map((tab) => (
								<button
									key={tab}
									type="button"
									onClick={() => setActiveTab(tab)}
									className={`py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
										activeTab === tab
											? 'bg-[var(--c-surface-3)] text-white border'
											: 'text-[var(--c-ink-muted)] hover:text-[var(--c-ink)] border border-transparent'
									}`}
								>
									{tab === 'search' ? 'Search Song' : 'Upload Audio'}
								</button>
							))}
						</div>

						{activeTab === 'search' ? (
							<NoteSongSearch
								selectedAudioUrl={selectedAudio?.url}
								previewUrlPlaying={previewUrlPlaying}
								onTogglePreview={togglePreview}
								onSelectTrack={handleSelectTrack}
							/>
						) : (
							<NoteAudioUpload
								curatorName={curatorName}
								selectedAudio={selectedAudio}
								uploading={uploading}
								uploadNotice={uploadNotice}
								uploadError={uploadError}
								onUploadingChange={setUploading}
								onNoticeChange={setUploadNotice}
								onErrorChange={setUploadError}
								onSelectAudio={setSelectedAudio}
								onUpdateAudioMeta={(patch) =>
									setSelectedAudio((prev) => (prev ? { ...prev, ...patch } : prev))
								}
								onStopPreview={stopPreview}
							/>
						)}
					</div>
				</div>

				<div className="px-5 py-3.5 border-t border-[var(--c-surface-2)] bg-[var(--c-chrome)] flex items-center justify-between gap-3 shrink-0">
					<div>
						{selectedAudio ? (
							<button
								type="button"
								onClick={handleClearAudio}
								className="text-xs font-medium text-[var(--c-ink-muted)] hover:text-[var(--c-ink)] transition cursor-pointer"
							>
								Clear Audio
							</button>
						) : (
							<span className="text-[11px] text-[var(--c-ink-dim)]">By {curatorName}</span>
						)}
					</div>

					<div className="flex items-center gap-2">
						<Button variant="secondary" size="sm" onClick={handleClose} className="rounded-full px-3.5">
							Cancel
						</Button>
						<Button
							variant="primary"
							size="sm"
							disabled={!text.trim() || uploading}
							onClick={handleSave}
							className="rounded-full px-4"
						>
							Save Note
						</Button>
					</div>
				</div>
			</div>
		</div>
	)
}
