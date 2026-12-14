import { useState, type FormEvent, type ReactNode } from 'react'
import { createPost, type ApiPost, type EchoPolicy } from '../../../lib/api'
import { Button } from '../reuse'
import { CheckIcon, GlobeIcon, LayersIcon, LockIcon, SpinnerIcon } from './modalIcons'
import { ModalShell } from './ModalShell'

export interface PublishPostModalProps {
	spaceId: string
	spaceName?: string
	onClose: () => void
	onPublished?: (post: ApiPost) => void
	onSubmit?: (params: {
		title: string
		body: string
		echo_policy: EchoPolicy
	}) => Promise<ApiPost | void> | void
}

const ECHO_POLICY_OPTIONS: {
	value: EchoPolicy
	label: string
	description: string
	icon: (props: { className?: string }) => ReactNode
}[] = [
	{
		value: 'space_only',
		label: 'Space Only',
		description: 'Stays private to this Space.',
		icon: LockIcon,
	},
	{
		value: 'realm_only',
		label: 'Realm Only',
		description: 'Echoable across this Realm.',
		icon: LayersIcon,
	},
	{
		value: 'universal',
		label: 'Universal',
		description: 'Echoable to any Realm.',
		icon: GlobeIcon,
	},
]

export function PublishPostModal({
	spaceId,
	spaceName,
	onClose,
	onPublished,
	onSubmit,
}: PublishPostModalProps) {
	const [title, setTitle] = useState('')
	const [body, setBody] = useState('')
	const [echoPolicy, setEchoPolicy] = useState<EchoPolicy>('realm_only')
	const [submitting, setSubmitting] = useState(false)
	const [error, setError] = useState<string | null>(null)

	const wordCount = body.trim() ? body.trim().split(/\s+/).length : 0

	const handleSubmit = async (e: FormEvent) => {
		e.preventDefault()
		const trimmedTitle = title.trim()
		const trimmedBody = body.trim()
		if (!trimmedTitle) {
			setError('Please add a title for your post.')
			return
		}
		if (!trimmedBody) {
			setError('Please write your post body before publishing.')
			return
		}

		setSubmitting(true)
		setError(null)
		try {
			const payload = {
				title: trimmedTitle,
				body: trimmedBody,
				echo_policy: echoPolicy,
			}

			const published = onSubmit
				? await onSubmit(payload)
				: await createPost(spaceId, payload)
			if (published) {
				onPublished?.(published)
			}
			onClose()
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Could not publish post')
		} finally {
			setSubmitting(false)
		}
	}

	return (
		<ModalShell
			eyebrow={spaceName ? `${spaceName} / Series` : 'Series Post'}
			title="Publish a Post"
			subtitle="Compose in Markdown and choose how far readers can echo it."
			maxWidthClass="sm:max-w-xl"
			onClose={onClose}
		>
			<form onSubmit={handleSubmit} className="space-y-4">
				<div className="space-y-1.5">
					<label htmlFor="post-title" className="block text-[11px] font-semibold text-[var(--c-ink-muted)]">
						Title
					</label>
					<input
						id="post-title"
						type="text"
						value={title}
						onChange={(e) => setTitle(e.target.value)}
						placeholder="Give this piece a clear headline"
						maxLength={140}
						autoFocus
						className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--c-surface-2)] focus:outline-none text-sm font-medium text-white placeholder:text-[var(--c-ink-dim)] transition"
					/>
				</div>

				<div className="space-y-1.5">
					<div className="flex items-center justify-between">
						<label htmlFor="post-body" className="text-[11px] font-semibold text-[var(--c-ink-muted)]">
							Body (Markdown)
						</label>
						<span className="text-[11px] text-[var(--c-ink-dim)]">
							{wordCount} {wordCount === 1 ? 'word' : 'words'}
						</span>
					</div>
					<textarea
						id="post-body"
						value={body}
						onChange={(e) => setBody(e.target.value)}
						placeholder="Write using Markdown (# headings, **bold**, > quotes, ```code```)..."
						rows={8}
						className="w-full px-3.5 py-3 rounded-xl bg-[var(--c-surface-2)] focus:outline-none text-sm font-mono leading-relaxed text-[var(--c-ink)] placeholder:text-[var(--c-ink-dim)] resize-y transition"
					/>
				</div>

				<div className="space-y-2">
					<div className="text-[11px] font-semibold text-[var(--c-ink-muted)]">Echo Policy</div>
					<div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
						{ECHO_POLICY_OPTIONS.map((option) => {
							const selected = echoPolicy === option.value
							const Icon = option.icon
							return (
								<button
									key={option.value}
									type="button"
									onClick={() => setEchoPolicy(option.value)}
									className={`p-3 rounded-2xl text-left transition cursor-pointer ${
										selected
											? 'bg-[var(--c-surface-2)] text-white'
											: 'bg-white/[0.02] hover:border-white/20 text-[var(--c-ink-body)]'
									}`}
								>
									<div className="flex items-center justify-between gap-2">
										<span
											className={`w-7 h-7 rounded-lg flex items-center justify-center ${
												selected
													? 'bg-[var(--c-surface-3)] text-[var(--c-accent)]'
													: 'bg-[var(--c-surface-2)] text-[var(--c-ink-muted)]'
											}`}
										>
											<Icon className="w-4 h-4" />
										</span>
										{selected && (
											<span className="w-4 h-4 rounded-full bg-[var(--c-accent)] text-[var(--c-bg)] flex items-center justify-center">
												<CheckIcon className="w-2.5 h-2.5" />
											</span>
										)}
									</div>
									<div className="text-xs font-semibold mt-2.5">{option.label}</div>
									<div className="text-[11px] text-[var(--c-ink-muted)] mt-0.5 leading-snug">
										{option.description}
									</div>
								</button>
							)
						})}
					</div>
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
						disabled={submitting || !title.trim() || !body.trim()}
						className="px-4 py-2 shadow-lg shadow-black/30"
					>
						{submitting && <SpinnerIcon className="w-3.5 h-3.5" />}
						Publish Post
					</Button>
				</div>
			</form>
		</ModalShell>
	)
}
