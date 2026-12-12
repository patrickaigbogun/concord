import { useEffect, useState } from 'react'
import { fetchRealmMembers } from '../../lib/api'
import { hapticTap } from '../../lib/haptics'
import { MAX_FREE_SPACES_PER_REALM, type Realm, type Space } from '../../lib/types'
import { isUuid } from '../../lib/url'
import { RealmSettingsTab } from './RealmSettingsTab'
import { SpacePersonaTab } from './SpacePersonaTab'
import { BottomSheet, Button } from './reuse'

export interface SpacePersonaState {
	title: string
	mood: string
	tag?: string
	is_anonymous: boolean
}

interface SpaceDetailsDrawerProps {
	realm: Realm
	space: Space
	role?: 'curator' | 'member'
	persona: SpacePersonaState
	defaultTitle: string
	onSelectSpace: (spaceId: string) => void
	onCreateSpace?: () => void
	onInviteSpaceMembers?: () => void
	onInviteRealmMembers?: () => void
	onUpdateSpace?: (updates: { name: string; description: string }) => void
	onSavePersona: (persona: SpacePersonaState) => Promise<void> | void
	onClose: () => void
}

type DrawerTab = 'space' | 'persona' | 'realm'

export function SpaceDetailsDrawer({
	realm,
	space,
	role = 'curator',
	persona,
	defaultTitle,
	onSelectSpace,
	onCreateSpace,
	onInviteSpaceMembers,
	onInviteRealmMembers,
	onUpdateSpace,
	onSavePersona,
	onClose,
}: SpaceDetailsDrawerProps) {
	const [tab, setTab] = useState<DrawerTab>('space')
	const canEditSpace = role === 'curator'
	const [editingSpace, setEditingSpace] = useState(false)
	const [spaceName, setSpaceName] = useState(space.name)
	const [spaceDesc, setSpaceDesc] = useState(space.description || '')
	const [realMemberCount, setRealMemberCount] = useState<number | null>(null)

	useEffect(() => {
		if (!isUuid(realm.id)) return
		let cancelled = false
		fetchRealmMembers(realm.id)
			.then((list) => {
				if (!cancelled) setRealMemberCount(list.length)
			})
			.catch(() => {})
		return () => {
			cancelled = true
		}
	}, [realm.id])

	const handleSaveSpaceDetails = (e: React.FormEvent) => {
		e.preventDefault()
		const nextName = spaceName.trim()
		if (!nextName) return
		onUpdateSpace?.({ name: nextName, description: spaceDesc.trim() })
		setEditingSpace(false)
	}

	return (
		<BottomSheet onClose={onClose} heightClassName="h-[84dvh]" maxWidthClassName="max-w-lg">
			<div className="flex-1 overflow-y-auto no-scrollbar pb-24">
				{tab === 'space' ? (
					<div>
						<div className="w-full">
							<div className="relative h-48 w-full overflow-hidden">
								<img src={realm.coverUrl} alt={realm.name} className="w-full h-full object-cover" />
							</div>

							<div className="-mt-8 px-5 flex flex-col items-center text-center relative z-10">
								<div
									className={`w-16 h-16 rounded-full bg-gradient-to-br ${space.orbGradient} ring-4 ring-[var(--c-chrome)] flex items-center justify-center text-[20px] font-bold text-[var(--c-ink)] shadow-xl`}
								>
									{space.name[0]}
								</div>
								<h2 className="mt-2 text-[22px] font-bold text-[var(--c-ink)] tracking-tight">{space.name}</h2>
								<p className="text-[13px] text-[var(--c-ink-muted)]">
									{realm.name} · {role === 'curator' ? 'Curator' : 'Member'}
								</p>
							</div>
						</div>

						<div className="px-5 pt-4 space-y-5">
							{editingSpace && canEditSpace ? (
								<form onSubmit={handleSaveSpaceDetails} className="rounded-2xl bg-[var(--c-surface-2)] p-4 space-y-3">
									<div className="space-y-1.5">
										<label className="text-[13px] font-semibold text-[var(--c-ink-body)]">Space Name</label>
										<input
											type="text"
											value={spaceName}
											onChange={(e) => setSpaceName(e.target.value)}
											maxLength={48}
											className="w-full rounded-xl bg-[var(--c-bg)] px-3.5 py-2.5 text-[15px] text-[var(--c-ink)] focus:outline-none"
										/>
									</div>
									<div className="space-y-1.5">
										<label className="text-[13px] font-semibold text-[var(--c-ink-body)]">Description</label>
										<textarea
											value={spaceDesc}
											onChange={(e) => setSpaceDesc(e.target.value)}
											rows={2}
											maxLength={180}
											className="w-full rounded-xl bg-[var(--c-bg)] px-3.5 py-2.5 text-[15px] text-[var(--c-ink)] resize-none focus:outline-none"
										/>
									</div>
									<div className="flex justify-end gap-2">
										<Button variant="secondary" size="sm" onClick={() => setEditingSpace(false)}>
											Cancel
										</Button>
										<Button type="submit" size="sm">
											Save
										</Button>
									</div>
								</form>
							) : (
								<div className="rounded-2xl bg-[var(--c-surface-2)] p-4 flex items-start justify-between gap-3">
									<p className="text-[14px] text-[var(--c-ink-body)]/90 leading-relaxed">
										{space.description || realm.description || 'A quiet Space for conversation and shared files.'}
									</p>
									{canEditSpace && (
										<Button variant="secondary" size="sm" onClick={() => setEditingSpace(true)} className="shrink-0">
											Edit
										</Button>
									)}
								</div>
							)}

							<div className="grid grid-cols-2 gap-2.5">
								<div className="rounded-2xl bg-[var(--c-surface-2)] p-3.5 text-center">
									<div className="text-[20px] font-bold text-[var(--c-ink)]">
										{realm.spaces.length}
										<span className="text-[13px] font-normal text-[var(--c-ink-muted)]">
											/{MAX_FREE_SPACES_PER_REALM}
										</span>
									</div>
									<div className="text-[12px] text-[var(--c-ink-muted)] mt-0.5">Spaces</div>
								</div>
								<div className="rounded-2xl bg-[var(--c-surface-2)] p-3.5 text-center">
									<div className="text-[20px] font-bold text-[var(--c-ink)]">{realMemberCount ?? 1}</div>
									<div className="text-[12px] text-[var(--c-ink-muted)] mt-0.5">Members</div>
								</div>
							</div>

							{(onInviteSpaceMembers || onInviteRealmMembers) && (
								<div className="flex flex-wrap items-center gap-2">
									{onInviteSpaceMembers && (
										<Button
											onClick={() => {
												hapticTap()
												onClose()
												onInviteSpaceMembers()
											}}
											className="flex-1 min-w-[140px]"
										>
											Add Space Members
										</Button>
									)}
									{onInviteRealmMembers && !realm.isDirect && (
										<Button
											variant="secondary"
											onClick={() => {
												hapticTap()
												onClose()
												onInviteRealmMembers()
											}}
											className="flex-1 min-w-[140px] text-[var(--c-accent)]"
										>
											Realm Members
										</Button>
									)}
								</div>
							)}

							<div className="space-y-2.5">
								<div className="flex items-center justify-between">
									<div className="text-[14px] font-semibold text-[var(--c-ink-body)]">
										Spaces in {realm.name}
									</div>
									{onCreateSpace && (
										<Button
											variant="secondary"
											size="sm"
											onClick={() => {
												onClose()
												onCreateSpace()
											}}
											className="text-[var(--c-accent)]"
										>
											+ New Space
										</Button>
									)}
								</div>
								<div className="grid grid-cols-2 gap-2">
									{realm.spaces.map((sp) => {
										const active = sp.id === space.id
										return (
											<button
												key={sp.id}
												type="button"
												onClick={() => {
													hapticTap()
													onSelectSpace(sp.id)
													onClose()
												}}
												className={`flex items-center gap-2.5 p-3 rounded-2xl text-left transition cursor-pointer ${
													active
														? 'bg-[var(--c-surface-3)] text-[var(--c-ink)]'
														: 'bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[var(--c-ink-body)]/85'
												}`}
											>
												<div
													className={`w-8 h-8 rounded-full bg-gradient-to-br ${sp.orbGradient} shrink-0 flex items-center justify-center text-[12px] font-bold text-[var(--c-ink)]`}
												>
													{sp.name[0]}
												</div>
												<div className="min-w-0">
													<div className="text-[14px] font-semibold truncate">{sp.name}</div>
												</div>
											</button>
										)
									})}
								</div>
							</div>
						</div>
					</div>
				) : tab === 'persona' ? (
					<SpacePersonaTab
						realm={realm}
						space={space}
						persona={persona}
						defaultTitle={defaultTitle}
						onSavePersona={onSavePersona}
					/>
				) : (
					<RealmSettingsTab realm={realm} />
				)}
			</div>

			<div className="pointer-events-none absolute inset-x-0 bottom-0 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 px-5 bg-gradient-to-t from-[var(--c-chrome)] via-[var(--c-chrome)]/95 to-transparent flex justify-center">
				<div className="pointer-events-auto flex items-center gap-1 p-1.5 rounded-full bg-[var(--c-surface-2)] shadow-2xl shadow-black/80">
					{(
						[
							{ id: 'space', label: 'Details' },
							{ id: 'persona', label: 'Persona' },
							...(canEditSpace && !realm.isDirect ? [{ id: 'realm', label: 'Settings' }] : []),
						] as Array<{ id: DrawerTab; label: string }>
					).map((item) => (
						<button
							key={item.id}
							type="button"
							onClick={() => {
								hapticTap()
								setTab(item.id)
							}}
							className={`px-4 py-2 rounded-full text-[13px] font-semibold transition cursor-pointer ${
								tab === item.id
									? 'bg-[var(--c-accent)] text-[var(--c-bg)]'
									: 'text-[var(--c-ink-body)]/80 hover:text-[var(--c-ink)]'
							}`}
						>
							{item.label}
						</button>
					))}
				</div>
			</div>
		</BottomSheet>
	)
}
