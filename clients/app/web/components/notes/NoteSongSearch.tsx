import { useEffect, useState } from 'react'
import { searchSongs, type MusicTrack } from '../../../lib/music'
import { formatDuration } from './noteFormat'
import { CheckIcon, CloseIcon, MusicNoteIcon, PauseIcon, PlayIcon, SearchIcon } from './noteIcons'

interface NoteSongSearchProps {
	selectedAudioUrl?: string
	previewUrlPlaying: string | null
	onTogglePreview: (url: string) => void
	onSelectTrack: (track: MusicTrack) => void
}

export function NoteSongSearch({
	selectedAudioUrl,
	previewUrlPlaying,
	onTogglePreview,
	onSelectTrack,
}: NoteSongSearchProps) {
	const [query, setQuery] = useState('')
	const [results, setResults] = useState<MusicTrack[]>([])
	const [searching, setSearching] = useState(false)
	const [hasSearched, setHasSearched] = useState(false)

	useEffect(() => {
		const trimmed = query.trim()
		if (!trimmed) {
			setResults([])
			setSearching(false)
			setHasSearched(false)
			return
		}

		const controller = new AbortController()
		setSearching(true)

		const timer = window.setTimeout(async () => {
			const tracks = await searchSongs(trimmed, controller.signal)
			if (!controller.signal.aborted) {
				setResults(tracks)
				setSearching(false)
				setHasSearched(true)
			}
		}, 300)

		return () => {
			window.clearTimeout(timer)
			controller.abort()
		}
	}, [query])

	return (
		<div className="space-y-3">
			<div className="relative">
				<span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--c-ink-dim)]">
					<SearchIcon className="w-4 h-4" />
				</span>
				<input
					type="text"
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					placeholder="Search songs, artists, or albums..."
					className="w-full rounded-xl bg-[var(--c-surface-2)] border focus:outline-none pl-10 pr-9 py-2 text-xs text-[var(--c-ink)] placeholder:text-[var(--c-ink-dim)] transition"
				/>
				{query && (
					<button
						type="button"
						onClick={() => setQuery('')}
						aria-label="Clear search"
						className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--c-ink-dim)] hover:text-[var(--c-ink)] transition cursor-pointer"
					>
						<CloseIcon className="w-3.5 h-3.5" />
					</button>
				)}
			</div>

			<div className="max-h-60 overflow-y-auto no-scrollbar space-y-1.5">
				{searching && (
					<div className="py-8 text-center text-xs text-[var(--c-ink-muted)]">
						Searching tracks...
					</div>
				)}

				{!searching && !query.trim() && (
					<div className="py-8 text-center text-xs text-[var(--c-ink-dim)]">
						Type a song or artist to attach a 30-second soundtrack preview.
					</div>
				)}

				{!searching && hasSearched && results.length === 0 && (
					<div className="py-8 text-center text-xs text-[var(--c-ink-dim)]">
						No playable previews found for “{query.trim()}”.
					</div>
				)}

				{!searching &&
					results.map((track) => {
						const isPlaying = previewUrlPlaying === track.previewUrl
						const isSelected = selectedAudioUrl === track.previewUrl

						return (
							<div
								key={track.id}
								className={`flex items-center justify-between gap-2.5 p-2 rounded-xl border transition ${
									isSelected
										? 'bg-[var(--c-surface-2)]'
										: 'bg-white/[0.02] border-white/[0.06] hover:border-white/[0.14]'
								}`}
							>
								<div className="flex items-center gap-2.5 min-w-0">
									<button
										type="button"
										onClick={() => onTogglePreview(track.previewUrl)}
										aria-label={isPlaying ? `Pause ${track.title}` : `Preview ${track.title}`}
										className="relative w-10 h-10 rounded-lg overflow-hidden shrink-0 bg-white/[0.06] border group cursor-pointer"
									>
										{track.artworkUrl ? (
											<img src={track.artworkUrl} alt="" className="w-full h-full object-cover" />
										) : (
											<span className="w-full h-full flex items-center justify-center text-[var(--c-ink-muted)]">
												<MusicNoteIcon className="w-4 h-4" />
											</span>
										)}
										<span
											className={`absolute inset-0 flex items-center justify-center bg-black/55 text-white transition ${
												isPlaying ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
											}`}
										>
											{isPlaying ? <PauseIcon className="w-3.5 h-3.5" /> : <PlayIcon className="w-3.5 h-3.5" />}
										</span>
									</button>

									<div className="min-w-0">
										<div className="text-xs font-semibold text-[var(--c-ink)] truncate">
											{track.title}
										</div>
										<div className="text-[11px] text-[var(--c-ink-muted)] truncate">
											{track.artist}
											{track.durationSec ? ` · ${formatDuration(track.durationSec)}` : ''}
										</div>
									</div>
								</div>

								<div className="shrink-0 flex items-center gap-1.5">
									<button
										type="button"
										onClick={() => onTogglePreview(track.previewUrl)}
										aria-label={isPlaying ? 'Pause preview' : 'Play 30s preview'}
										className={`p-1.5 rounded-full border transition cursor-pointer ${
											isPlaying
												? 'bg-[var(--c-surface-3)] text-[var(--c-accent)]'
												: 'bg-white/[0.04] text-[var(--c-ink-muted)] hover:text-white'
										}`}
									>
										{isPlaying ? <PauseIcon className="w-3 h-3" /> : <PlayIcon className="w-3 h-3" />}
									</button>
									<button
										type="button"
										onClick={() => onSelectTrack(track)}
										className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition flex items-center gap-1 cursor-pointer ${
											isSelected
												? 'bg-[var(--c-accent)] text-[var(--c-bg)]'
												: 'bg-white/[0.06] hover:bg-white/[0.14] text-[var(--c-ink)]'
										}`}
									>
										{isSelected && <CheckIcon className="w-3 h-3" />}
										<span>{isSelected ? 'Selected' : 'Select'}</span>
									</button>
								</div>
							</div>
						)
					})}
			</div>
		</div>
	)
}
