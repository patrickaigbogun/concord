import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { getSession } from '../../../lib/auth'
import { uploadFile } from '../../../lib/storage'
import {
	ACCEPTED_AUDIO_EXTENSIONS,
	isSupportedAudioFile,
	stripExtension,
	type SelectedAudio,
} from './noteFormat'
import { UploadIcon } from './noteIcons'

interface NoteAudioUploadProps {
	curatorName: string
	selectedAudio: SelectedAudio | null
	uploading: boolean
	uploadNotice: string | null
	uploadError: string | null
	onUploadingChange: (uploading: boolean) => void
	onNoticeChange: (notice: string | null) => void
	onErrorChange: (error: string | null) => void
	onSelectAudio: (audio: SelectedAudio) => void
	onUpdateAudioMeta: (patch: Partial<Pick<SelectedAudio, 'title' | 'artist'>>) => void
	onStopPreview: () => void
}

export function NoteAudioUpload({
	curatorName,
	selectedAudio,
	uploading,
	uploadNotice,
	uploadError,
	onUploadingChange,
	onNoticeChange,
	onErrorChange,
	onSelectAudio,
	onUpdateAudioMeta,
	onStopPreview,
}: NoteAudioUploadProps) {
	const [dragOver, setDragOver] = useState(false)
	const fileInputRef = useRef<HTMLInputElement>(null)

	const handleAudioFile = async (file: File) => {
		if (!isSupportedAudioFile(file)) {
			onErrorChange('Please select an audio file (.mp3, .m4a, .wav, .ogg, or .webm).')
			return
		}

		onErrorChange(null)
		onNoticeChange(null)
		onUploadingChange(true)
		onStopPreview()

		const cleanTitle = stripExtension(file.name)

		try {
			const asset = await uploadFile(file)
			onSelectAudio({
				title: cleanTitle,
				artist: curatorName,
				url: asset.url,
				source: 'upload',
			})
			onNoticeChange('Uploaded to Realm storage.')
		} catch (err) {
			if (getSession()?.access_token) {
				onErrorChange(err instanceof Error ? err.message : 'Could not upload audio.')
			} else {
				const localUrl = URL.createObjectURL(file)
				onSelectAudio({
					title: cleanTitle,
					artist: curatorName,
					url: localUrl,
					source: 'local',
				})
				onNoticeChange(
					'Sign in to persist audio to cloud storage. Using local session preview for now.'
				)
			}
		} finally {
			onUploadingChange(false)
		}
	}

	const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0]
		if (file) {
			void handleAudioFile(file)
		}
		e.target.value = ''
	}

	const handleDrop = (e: DragEvent<HTMLDivElement>) => {
		e.preventDefault()
		setDragOver(false)
		const file = e.dataTransfer.files?.[0]
		if (file) {
			void handleAudioFile(file)
		}
	}

	return (
		<div className="space-y-3">
			<input
				ref={fileInputRef}
				type="file"
				accept={`${ACCEPTED_AUDIO_EXTENSIONS},audio/*`}
				onChange={handleFileChange}
				className="hidden"
			/>

			<div
				onDragOver={(e) => {
					e.preventDefault()
					setDragOver(true)
				}}
				onDragLeave={() => setDragOver(false)}
				onDrop={handleDrop}
				onClick={() => !uploading && fileInputRef.current?.click()}
				role="button"
				tabIndex={0}
				onKeyDown={(e) => {
					if ((e.key === 'Enter' || e.key === ' ') && !uploading) {
						e.preventDefault()
						fileInputRef.current?.click()
					}
				}}
				className={`rounded-2xl border border-dashed p-6 text-center transition cursor-pointer ${
					dragOver
						? 'bg-[var(--c-surface-2)]'
						: 'bg-[var(--c-surface-2)]/70 hover:border-white/25 hover:bg-[var(--c-surface-2)]'
				}`}
			>
				<div className="w-10 h-10 mx-auto rounded-full bg-white/[0.06] border flex items-center justify-center text-[var(--c-accent)] mb-2.5">
					<UploadIcon className="w-5 h-5" />
				</div>
				<div className="text-xs font-semibold text-[var(--c-ink)]">
					{uploading ? 'Uploading audio...' : 'Click or drop an audio file'}
				</div>
				<div className="text-[11px] text-[var(--c-ink-dim)] mt-1">
					MP3, M4A, WAV, OGG, or WEBM
				</div>
			</div>

			{selectedAudio && (selectedAudio.source === 'upload' || selectedAudio.source === 'local') && (
				<div className="grid grid-cols-2 gap-2.5">
					<div>
						<label className="block text-[10px] text-[var(--c-ink-dim)] mb-1">Track Title</label>
						<input
							type="text"
							value={selectedAudio.title}
							onChange={(e) => onUpdateAudioMeta({ title: e.target.value })}
							className="w-full rounded-xl bg-[var(--c-surface-2)] border focus:outline-none px-3 py-1.5 text-xs text-[var(--c-ink)]"
						/>
					</div>
					<div>
						<label className="block text-[10px] text-[var(--c-ink-dim)] mb-1">Artist / Credit</label>
						<input
							type="text"
							value={selectedAudio.artist || ''}
							onChange={(e) => onUpdateAudioMeta({ artist: e.target.value })}
							className="w-full rounded-xl bg-[var(--c-surface-2)] border focus:outline-none px-3 py-1.5 text-xs text-[var(--c-ink)]"
						/>
					</div>
				</div>
			)}

			{uploadNotice && (
				<p className="text-[11px] text-[var(--c-accent)] bg-[var(--c-surface-2)] border rounded-xl px-3 py-2">
					{uploadNotice}
				</p>
			)}

			{uploadError && (
				<p className="text-[11px] text-red-300 border border-red-500/25 rounded-xl px-3 py-2">
					{uploadError}
				</p>
			)}
		</div>
	)
}
