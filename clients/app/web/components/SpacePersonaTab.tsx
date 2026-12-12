import { useState } from 'react'
import { hapticTap } from '../../lib/haptics'
import type { Realm, Space } from '../../lib/types'
import type { SpacePersonaState } from './SpaceDetailsDrawer'
import { Button, Toggle } from './reuse'

const MOOD_PRESETS = [
	'Writing quietly',
	'Deep work',
	'Listening to music',
	'Just lurking',
	'Open to chat',
]

interface SpacePersonaTabProps {
	realm: Realm
	space: Space
	persona: SpacePersonaState
	defaultTitle: string
	onSavePersona: (persona: SpacePersonaState) => Promise<void> | void
}

/** Per-Space contextual persona editor (title, mood, tag, anonymous toggle). */
export function SpacePersonaTab({
	realm,
	space,
	persona,
	defaultTitle,
	onSavePersona,
}: SpacePersonaTabProps) {
	const [title, setTitle] = useState(persona.title || defaultTitle)
	const [mood, setMood] = useState(persona.mood || '')
	const [tag, setTag] = useState(persona.tag || '')
	const [isAnonymous, setIsAnonymous] = useState(persona.is_anonymous)
	const [saving, setSaving] = useState(false)
	const [saved, setSaved] = useState(false)
	const [error, setError] = useState<string | null>(null)

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault()
		setSaving(true)
		setError(null)
		try {
			await onSavePersona({
				title: title.trim() || defaultTitle,
				mood: mood.trim(),
				tag: tag.trim().replace(/^@+/, ''),
				is_anonymous: isAnonymous,
			})
			setSaved(true)
			window.setTimeout(() => setSaved(false), 1800)
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Could not save persona')
		} finally {
			setSaving(false)
		}
	}

	return (
		<form onSubmit={handleSubmit} className="px-5 pt-2 pb-5 space-y-5">
			<div>
				<h2 className="text-[20px] font-bold text-[var(--c-ink)]">Your Persona</h2>
				<p className="text-[13px] text-[var(--c-ink-muted)]">
					How you appear in {realm.name} / {space.name}
				</p>
			</div>

			<div className="rounded-2xl bg-[var(--c-surface-2)] p-4 flex items-center gap-3.5">
				<div className="w-12 h-12 rounded-full bg-[var(--c-accent)] flex items-center justify-center text-[17px] font-bold text-[var(--c-bg)] shrink-0">
					{isAnonymous ? '?' : (title || defaultTitle)[0]?.toUpperCase()}
				</div>
				<div className="min-w-0 flex-1">
					<div className="flex items-center gap-2">
						<span className="text-[16px] font-bold text-[var(--c-ink)] truncate">
							{isAnonymous ? 'Anonymous' : title || defaultTitle}
						</span>
						{tag && !isAnonymous && (
							<span className="text-[13px] text-[var(--c-accent)] truncate">@{tag.replace(/^@+/, '')}</span>
						)}
					</div>
					<p className="text-[13px] text-[var(--c-ink-muted)] truncate mt-0.5">
						{mood || 'Set a mood for this Realm…'}
					</p>
				</div>
			</div>

			<div className="space-y-1.5">
				<label htmlFor="persona-title" className="block text-[14px] font-semibold text-[var(--c-ink-body)]">
					Title
				</label>
				<input
					id="persona-title"
					type="text"
					value={title}
					onChange={(e) => setTitle(e.target.value)}
					placeholder="Your Realm or Space name"
					maxLength={40}
					disabled={isAnonymous}
					className="w-full rounded-2xl bg-[var(--c-surface-2)] px-4 py-3 text-[15px] text-[var(--c-ink)] placeholder:text-[var(--c-ink-dim)] focus:outline-none disabled:opacity-45"
				/>
			</div>

			<div className="space-y-2">
				<label htmlFor="persona-mood" className="block text-[14px] font-semibold text-[var(--c-ink-body)]">
					Mood
				</label>
				<input
					id="persona-mood"
					type="text"
					value={mood}
					onChange={(e) => setMood(e.target.value)}
					placeholder="What's your current mood or vibe?"
					maxLength={90}
					className="w-full rounded-2xl bg-[var(--c-surface-2)] px-4 py-3 text-[15px] text-[var(--c-ink)] placeholder:text-[var(--c-ink-dim)] focus:outline-none"
				/>
				<div className="flex flex-wrap gap-1.5">
					{MOOD_PRESETS.map((preset) => (
						<button
							key={preset}
							type="button"
							onClick={() => {
								hapticTap()
								setMood(preset)
							}}
							className="px-3 py-1.5 rounded-xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[12px] font-medium text-[var(--c-ink-body)] cursor-pointer transition"
						>
							{preset}
						</button>
					))}
				</div>
			</div>

			<div className="space-y-1.5">
				<label htmlFor="persona-handle" className="block text-[14px] font-semibold text-[var(--c-ink-body)]">
					Tag
				</label>
				<input
					id="persona-handle"
					type="text"
					value={tag}
					onChange={(e) => setTag(e.target.value.replace(/[^a-zA-Z0-9._-]/g, ''))}
					placeholder="e.g. nightowl"
					maxLength={28}
					disabled={isAnonymous}
					className="w-full rounded-2xl bg-[var(--c-surface-2)] px-4 py-3 text-[15px] text-[var(--c-ink)] placeholder:text-[var(--c-ink-dim)] focus:outline-none disabled:opacity-45"
				/>
			</div>

			<Toggle
				checked={isAnonymous}
				label="Appear Anonymous"
				description="Hide your title & tag in this Space"
				onChange={() => setIsAnonymous((v) => !v)}
			/>

			{error && <div className="rounded-xl px-4 py-2.5 text-[13px] text-red-300">{error}</div>}

			<Button type="submit" disabled={saving} className="w-full py-3.5 text-[15px]">
				{saving ? 'Saving…' : saved ? 'Persona Saved' : 'Save Persona'}
			</Button>
		</form>
	)
}
