import { MAX_NOTE_LENGTH } from './noteFormat'
import { CloseIcon } from './noteIcons'

interface NoteModalHeaderProps {
	onClose: () => void
}

export function NoteModalHeader({ onClose }: NoteModalHeaderProps) {
	return (
		<div className="px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0">
			<div>
				<div className="text-[10px] text-[var(--c-accent)] font-semibold">Curator Note</div>
				<h2 className="text-base font-bold text-white tracking-tight mt-0.5">
					Set Realm Note &amp; Music
				</h2>
			</div>
			<button
				type="button"
				onClick={onClose}
				aria-label="Close modal"
				className="p-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border text-[var(--c-ink-body)] hover:text-white transition cursor-pointer"
			>
				<CloseIcon className="w-4 h-4" />
			</button>
		</div>
	)
}

interface NoteTextInputProps {
	text: string
	onChange: (value: string) => void
}

export function NoteTextInput({ text, onChange }: NoteTextInputProps) {
	return (
		<div className="space-y-1.5">
			<div className="flex items-center justify-between">
				<label htmlFor="realm-note-text" className="text-[11px] font-semibold text-[var(--c-ink-muted)]">
					Realm Note
				</label>
				<span className="text-[10px] text-[var(--c-ink-dim)]">
					{text.length}/{MAX_NOTE_LENGTH}
				</span>
			</div>
			<textarea
				id="realm-note-text"
				rows={2}
				maxLength={MAX_NOTE_LENGTH}
				value={text}
				onChange={(e) => onChange(e.target.value)}
				placeholder="Leave a quiet editorial note for everyone in this Realm..."
				className="w-full rounded-2xl bg-[var(--c-surface-2)] border focus:outline-none px-3.5 py-2.5 text-sm font-editorial italic text-[var(--c-ink)] placeholder:text-[var(--c-ink-dim)] resize-none transition"
			/>
		</div>
	)
}
