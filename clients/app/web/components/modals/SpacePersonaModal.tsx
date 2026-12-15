import { useState, type FormEvent } from 'react'
import { updateSpaceIdentity } from '../../../lib/api'
import { Button, Toggle } from '../reuse'
import { MaskIcon, SpinnerIcon } from './modalIcons'
import { ModalShell } from './ModalShell'
import { sanitizeTag } from './modalUtils'

export interface SpacePersonaModalProps {
	spaceId: string
	spaceName?: string
	initialTag?: string
	initialDisplayName?: string
	initialIsAnonymous?: boolean
	defaultDisplayName?: string
	onClose: () => void
	onSaved?: (identity: {
		tag?: string
		display_name?: string
		is_anonymous: boolean
	}) => void
	onSubmit?: (params: {
		tag?: string
		display_name?: string
		is_anonymous: boolean
	}) => Promise<void> | void
}

export function SpacePersonaModal({
	spaceId,
	spaceName,
	initialTag = '',
	initialDisplayName = '',
	initialIsAnonymous = false,
	defaultDisplayName = 'Concord Member',
	onClose,
	onSaved,
	onSubmit,
}: SpacePersonaModalProps) {
	const [tag, setTag] = useState(sanitizeTag(initialTag))
	const [displayName, setDisplayName] = useState(initialDisplayName)
	const [isAnonymous, setIsAnonymous] = useState(initialIsAnonymous)
	const [submitting, setSubmitting] = useState(false)
	const [error, setError] = useState<string | null>(null)

	const previewName = isAnonymous
		? 'Anonymous'
		: displayName.trim() || defaultDisplayName
	const previewTag = isAnonymous ? '@anonymous' : tag ? `@${tag}` : '@member'

	const handleSubmit = async (e: FormEvent) => {
		e.preventDefault()
		setSubmitting(true)
		setError(null)

		const payload = {
			tag: tag.trim() || undefined,
			display_name: displayName.trim() || undefined,
			is_anonymous: isAnonymous,
		}

		try {
			if (onSubmit) {
				await onSubmit(payload)
			} else {
				await updateSpaceIdentity(spaceId, payload)
			}
			onSaved?.(payload)
			onClose()
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Could not update Space persona')
		} finally {
			setSubmitting(false)
		}
	}

	return (
		<ModalShell
			eyebrow={spaceName ? `${spaceName} / Persona` : 'Contextual Identity'}
			title="Space Persona"
			subtitle="Customize how you appear inside this Space without changing your global profile."
			onClose={onClose}
		>
			<form onSubmit={handleSubmit} className="space-y-4">
				<div className="rounded-2xl bg-[var(--c-surface-2)] p-3.5 flex items-center gap-3">
					<div
						className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
							isAnonymous
								? 'bg-[var(--c-surface-2)] text-[var(--c-ink-body)]'
								: 'bg-[var(--c-accent)] text-[var(--c-bg)]'
						}`}
					>
						{isAnonymous ? <MaskIcon className="w-4 h-4" /> : previewName.slice(0, 2).toUpperCase()}
					</div>
					<div className="min-w-0">
						<div className="text-sm font-semibold text-white truncate">{previewName}</div>
						<div className="text-xs text-[var(--c-ink-muted)] truncate">{previewTag}</div>
					</div>
				</div>

				<div className="space-y-1.5">
					<label htmlFor="persona-tag" className="block text-[11px] font-semibold text-[var(--c-ink-muted)]">
						Contextual @tag
					</label>
					<div className="relative flex items-center">
						<span className="absolute left-3.5 text-sm font-mono text-[var(--c-ink-dim)] select-none">@</span>
						<input
							id="persona-tag"
							type="text"
							value={tag}
							disabled={isAnonymous}
							onChange={(e) => setTag(sanitizeTag(e.target.value))}
							placeholder="nightowl"
							maxLength={32}
							className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-[var(--c-surface-2)] focus:outline-none disabled:opacity-45 text-sm font-mono text-white placeholder:text-[var(--c-ink-dim)] transition"
						/>
					</div>
					<p className="text-[11px] text-[var(--c-ink-dim)]">
						Scoped only to this Space. Letters, numbers, dots, underscores, or hyphens.
					</p>
				</div>

				<div className="space-y-1.5">
					<label htmlFor="persona-display-name" className="block text-[11px] font-semibold text-[var(--c-ink-muted)]">
						Display Name Override
					</label>
					<input
						id="persona-display-name"
						type="text"
						value={displayName}
						disabled={isAnonymous}
						onChange={(e) => setDisplayName(e.target.value)}
						placeholder={defaultDisplayName}
						maxLength={64}
						className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--c-surface-2)] focus:outline-none disabled:opacity-45 text-sm text-white placeholder:text-[var(--c-ink-dim)] transition"
					/>
				</div>

				<Toggle
					checked={isAnonymous}
					label="Appear Anonymously"
					description="Hide your display name and @tag on messages and posts in this Space."
					onChange={() => setIsAnonymous((prev) => !prev)}
				/>

				{error && (
					<div className="rounded-xl px-3.5 py-2.5 text-xs text-red-300">{error}</div>
				)}

				<div className="flex items-center justify-end gap-2 pt-2">
					<Button variant="secondary" size="sm" onClick={onClose} className="px-4 py-2">
						Cancel
					</Button>
					<Button
						type="submit"
						variant="primary"
						size="sm"
						disabled={submitting}
						className="px-4 py-2 shadow-lg shadow-black/30"
					>
						{submitting && <SpinnerIcon className="w-3.5 h-3.5" />}
						Save Persona
					</Button>
				</div>
			</form>
		</ModalShell>
	)
}
