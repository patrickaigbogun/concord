import type { SelectedAudio } from './noteFormat'
import { MusicNoteIcon, PauseIcon, PlayIcon, TrashIcon } from './noteIcons'

interface NoteAudioPreviewCardProps {
	audio: SelectedAudio
	isPlaying: boolean
	onTogglePreview: (url: string) => void
	onClear: () => void
}

export function NoteAudioPreviewCard({
	audio,
	isPlaying,
	onTogglePreview,
	onClear,
}: NoteAudioPreviewCardProps) {
	return (
		<div className="rounded-2xl bg-[var(--c-surface-2)] border px-3.5 py-2.5 flex items-center justify-between gap-3">
			<div className="flex items-center gap-3 min-w-0">
				{audio.artworkUrl ? (
					<img
						src={audio.artworkUrl}
						alt=""
						className="w-9 h-9 rounded-lg object-cover shrink-0 border"
					/>
				) : (
					<div className="w-9 h-9 rounded-lg bg-[var(--c-surface-2)] border flex items-center justify-center shrink-0 text-[var(--c-accent)]">
						<MusicNoteIcon className="w-4 h-4" />
					</div>
				)}
				<div className="min-w-0">
					<div className="text-xs font-semibold text-white truncate">{audio.title}</div>
					<div className="text-[11px] text-[var(--c-ink-muted)] truncate">
						{audio.artist || 'Attached audio'}
						{audio.source === 'local' ? ' · Local preview' : ''}
					</div>
				</div>
			</div>

			<div className="shrink-0 flex items-center gap-1.5">
				{audio.url && (
					<button
						type="button"
						onClick={() => onTogglePreview(audio.url)}
						aria-label={isPlaying ? 'Pause selected audio' : 'Preview selected audio'}
						className="p-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-white transition cursor-pointer"
					>
						{isPlaying ? <PauseIcon className="w-3.5 h-3.5" /> : <PlayIcon className="w-3.5 h-3.5" />}
					</button>
				)}
				<button
					type="button"
					onClick={onClear}
					title="Remove audio"
					aria-label="Remove audio"
					className="p-2 rounded-full bg-white/[0.05] hover:bg-red-500/20 text-[var(--c-ink-muted)] hover:text-red-300 transition cursor-pointer"
				>
					<TrashIcon className="w-3.5 h-3.5" />
				</button>
			</div>
		</div>
	)
}
