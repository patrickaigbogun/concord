import { useState } from 'react'
import toast from 'react-hot-toast'
import { updateRealmSettings } from '../../lib/api'
import type { Realm } from '../../lib/types'
import { isUuid } from '../../lib/url'
import { Button, Toggle } from './reuse'

interface RealmSettingsTabProps {
	realm: Realm
	initialAllowGhosts?: boolean
}

/** Curator-only Realm Settings tab (Ghost visibility, Realm name & description). */
export function RealmSettingsTab({ realm, initialAllowGhosts = false }: RealmSettingsTabProps) {
	const [allowGhosts, setAllowGhosts] = useState(initialAllowGhosts)
	const [savingGhosts, setSavingGhosts] = useState(false)
	const [name, setName] = useState(realm.name)
	const [description, setDescription] = useState(realm.description || '')
	const [saving, setSaving] = useState(false)

	const handleToggleGhosts = async () => {
		if (!isUuid(realm.id) || savingGhosts) return
		const next = !allowGhosts
		setAllowGhosts(next)
		setSavingGhosts(true)
		try {
			await updateRealmSettings(realm.id, { allow_ghosts: next })
			toast.success(next ? 'Ghosts can now observe Spaces' : 'Spaces hidden from non-members')
		} catch (err) {
			setAllowGhosts(!next)
			toast.error(err instanceof Error ? err.message : 'Could not update setting')
		} finally {
			setSavingGhosts(false)
		}
	}

	const handleSave = async (e: React.FormEvent) => {
		e.preventDefault()
		if (!isUuid(realm.id) || saving) return
		setSaving(true)
		try {
			await updateRealmSettings(realm.id, {
				name: name.trim() || realm.name,
				description: description.trim(),
			})
			toast.success('Realm settings saved')
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Could not save Realm settings')
		} finally {
			setSaving(false)
		}
	}

	return (
		<div className="px-5 pt-4 space-y-5">
			<div className="text-center space-y-1">
				<h2 className="text-[20px] font-bold text-[var(--c-ink)] tracking-tight">Realm Settings</h2>
				<p className="text-[13px] text-[var(--c-ink-muted)]">Curator controls for {realm.name}</p>
			</div>

			<Toggle
				checked={allowGhosts}
				disabled={savingGhosts}
				label="Allow Ghosts"
				description="Realm members can observe Spaces they haven't joined yet, without being able to converse"
				onChange={() => void handleToggleGhosts()}
			/>

			<form onSubmit={handleSave} className="rounded-2xl bg-[var(--c-surface-2)] p-4 space-y-3">
				<div className="space-y-1.5">
					<label className="text-[13px] font-semibold text-[var(--c-ink-body)]">Realm Name</label>
					<input
						type="text"
						value={name}
						onChange={(e) => setName(e.target.value)}
						maxLength={48}
						className="w-full rounded-xl bg-[var(--c-bg)] px-3.5 py-2.5 text-[15px] text-[var(--c-ink)] focus:outline-none"
					/>
				</div>
				<div className="space-y-1.5">
					<label className="text-[13px] font-semibold text-[var(--c-ink-body)]">Description</label>
					<textarea
						value={description}
						onChange={(e) => setDescription(e.target.value)}
						rows={2}
						maxLength={180}
						className="w-full rounded-xl bg-[var(--c-bg)] px-3.5 py-2.5 text-[15px] text-[var(--c-ink)] resize-none focus:outline-none"
					/>
				</div>
				<Button type="submit" disabled={saving} className="w-full py-3 rounded-xl">
					{saving ? 'Saving…' : 'Save Realm Settings'}
				</Button>
			</form>
		</div>
	)
}
