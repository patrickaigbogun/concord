import { useState, type FormEvent } from 'react'
import { createSpace, type ApiSpace } from '../../../lib/api'
import { MAX_FREE_SPACES_PER_REALM } from '../../../lib/types'
import { Button } from '../reuse'
import { SparklesIcon, SpinnerIcon } from './modalIcons'
import { ModalShell } from './ModalShell'
import { slugify } from './modalUtils'

export interface CreateSpaceModalProps {
	realmId: string
	realmName?: string
	currentSpaceCount: number
	onClose: () => void
	onCreated?: (space: ApiSpace) => void
	onUpgradeClick?: () => void
	onSubmit?: (params: {
		realm_id: string
		name: string
		slug: string
		description?: string
		kind?: string
	}) => Promise<ApiSpace | void> | void
}

export function CreateSpaceModal({
	realmId,
	realmName,
	currentSpaceCount,
	onClose,
	onCreated,
	onUpgradeClick,
	onSubmit,
}: CreateSpaceModalProps) {
	const [name, setName] = useState('')
	const [description, setDescription] = useState('')
	const [submitting, setSubmitting] = useState(false)
	const [error, setError] = useState<string | null>(null)

	const limitReached = currentSpaceCount >= MAX_FREE_SPACES_PER_REALM
	const derivedSlug = slugify(name)

	const handleSubmit = async (e: FormEvent) => {
		e.preventDefault()
		if (limitReached) return
		const trimmedName = name.trim()
		if (!trimmedName) {
			setError('Space name is required.')
			return
		}

		setSubmitting(true)
		setError(null)
		try {
			const payload = {
				realm_id: realmId,
				name: trimmedName,
				slug: derivedSlug || `space-${Date.now().toString(36)}`,
				description: description.trim() || undefined,
				kind: 'group',
			}

			const created = onSubmit ? await onSubmit(payload) : await createSpace(payload)
			if (created) {
				onCreated?.(created)
			}
			onClose()
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Could not create Space')
		} finally {
			setSubmitting(false)
		}
	}

	return (
		<ModalShell
			eyebrow={realmName ? `${realmName} / Spaces` : 'New Space'}
			title="Create a Space"
			subtitle="A focused Space for conversation, long-form Series, and shared files."
			onClose={onClose}
		>
			<div className="mb-4 flex items-center justify-between rounded-2xl bg-[var(--c-surface-2)] px-3.5 py-2.5">
				<span className="text-xs text-[var(--c-ink-muted)]">Spaces in this Realm</span>
				<span className={`text-xs font-semibold ${limitReached ? 'text-[var(--c-accent)]' : 'text-[var(--c-ink)]'}`}>
					{currentSpaceCount}/{MAX_FREE_SPACES_PER_REALM}
				</span>
			</div>

			{limitReached ? (
				<div className="space-y-4">
					<div className="rounded-2xl bg-[var(--c-surface-2)] p-5 text-center space-y-3">
						<div className="mx-auto w-11 h-11 rounded-2xl bg-[var(--c-surface-2)] flex items-center justify-center text-[var(--c-accent)]">
							<SparklesIcon className="w-5 h-5" />
						</div>
						<div>
							<div className="text-sm font-bold text-white">
								{MAX_FREE_SPACES_PER_REALM}/{MAX_FREE_SPACES_PER_REALM} Free Tier Limit Reached
							</div>
							<p className="text-xs text-[var(--c-ink-body)] mt-1.5 leading-relaxed">
								Free Realms include up to {MAX_FREE_SPACES_PER_REALM} Spaces to keep communities intentional.
								Upgrade this Realm to unlock unlimited Spaces and expanded media storage.
							</p>
						</div>
						{onUpgradeClick && (
							<Button variant="primary" size="sm" onClick={onUpgradeClick} className="w-full py-2.5">
								Upgrade Realm
							</Button>
						)}
					</div>

					<div className="flex justify-end">
						<Button variant="secondary" size="sm" onClick={onClose} className="px-4 py-2">
							Close
						</Button>
					</div>
				</div>
			) : (
				<form onSubmit={handleSubmit} className="space-y-4">
					<div className="space-y-1.5">
						<label htmlFor="space-name" className="block text-[11px] font-semibold text-[var(--c-ink-muted)]">
							Name
						</label>
						<input
							id="space-name"
							type="text"
							value={name}
							onChange={(e) => setName(e.target.value)}
							placeholder="e.g. Field Notes"
							maxLength={48}
							autoFocus
							className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--c-surface-2)] focus:outline-none text-sm text-white placeholder:text-[var(--c-ink-dim)] transition"
						/>
					</div>

					<div className="space-y-1.5">
						<label htmlFor="space-description" className="block text-[11px] font-semibold text-[var(--c-ink-muted)]">
							Description
						</label>
						<textarea
							id="space-description"
							value={description}
							onChange={(e) => setDescription(e.target.value)}
							placeholder="What happens inside this Space?"
							rows={3}
							maxLength={240}
							className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--c-surface-2)] focus:outline-none text-sm text-white placeholder:text-[var(--c-ink-dim)] resize-none transition"
						/>
					</div>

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
							disabled={submitting || !name.trim()}
							className="px-4 py-2 shadow-lg shadow-black/30"
						>
							{submitting && <SpinnerIcon className="w-3.5 h-3.5" />}
							Create Space
						</Button>
					</div>
				</form>
			)}
		</ModalShell>
	)
}
