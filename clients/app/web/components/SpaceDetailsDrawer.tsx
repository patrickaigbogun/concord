import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { fetchRealmMembers, updateRealmSettings } from '../../lib/api'
import { hapticTap } from '../../lib/haptics'
import { MAX_FREE_SPACES_PER_REALM, type Realm, type Space } from '../../lib/types'
import { isUuid } from '../../lib/url'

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

const MOOD_PRESETS = [
	'Writing quietly',
	'Deep work',
	'Listening to music',
	'Just lurking',
	'Open to chat',
]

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

	const [title, setTitle] = useState(persona.title || defaultTitle)
	const [mood, setMood] = useState(persona.mood || '')
	const [tag, setTag] = useState(persona.tag || '')
	const [isAnonymous, setIsAnonymous] = useState(persona.is_anonymous)
	const [savingPersona, setSavingPersona] = useState(false)
	const [savedFeedback, setSavedFeedback] = useState(false)
	const [personaError, setPersonaError] = useState<string | null>(null)

	// Swipe-down-to-dismiss gesture state
	const scrollRef = useRef<HTMLDivElement>(null)
	const dragStartYRef = useRef<number | null>(null)
	const startedAtTopRef = useRef(false)
	const [dragOffsetY, setDragOffsetY] = useState(0)

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') onClose()
		}
		window.addEventListener('keydown', onKey)
		return () => window.removeEventListener('keydown', onKey)
	}, [onClose])

	const handleTouchStart = (e: React.TouchEvent, fromHandle = false) => {
		dragStartYRef.current = e.touches[0].clientY
		startedAtTopRef.current = fromHandle || (scrollRef.current?.scrollTop ?? 0) <= 2
	}

	const handleTouchMove = (e: React.TouchEvent) => {
		if (dragStartYRef.current === null || !startedAtTopRef.current) return
		const dy = e.touches[0].clientY - dragStartYRef.current
		if (dy > 0) setDragOffsetY(dy)
	}

	const handleTouchEnd = () => {
		if (dragOffsetY > 90) {
			hapticTap()
			onClose()
		}
		setDragOffsetY(0)
		dragStartYRef.current = null
		startedAtTopRef.current = false
	}

	const [realMemberCount, setRealMemberCount] = useState<number | null>(null)
	const [allowGhosts, setAllowGhosts] = useState(false)
	const [savingGhosts, setSavingGhosts] = useState(false)
	const [realmNameInput, setRealmNameInput] = useState(realm.name)
	const [realmDescInput, setRealmDescInput] = useState(realm.description || '')
	const [savingRealm, setSavingRealm] = useState(false)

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

	const handleToggleGhosts = async () => {
		if (!isUuid(realm.id) || savingGhosts) return
		const next = !allowGhosts
		setAllowGhosts(next)
		setSavingGhosts(true)
		hapticTap()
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

	const handleSaveRealmSettings = async (e: React.FormEvent) => {
		e.preventDefault()
		if (!isUuid(realm.id) || savingRealm) return
		setSavingRealm(true)
		try {
			await updateRealmSettings(realm.id, {
				name: realmNameInput.trim() || realm.name,
				description: realmDescInput.trim(),
			})
			toast.success('Realm settings saved')
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Could not save Realm settings')
		} finally {
			setSavingRealm(false)
		}
	}

	const handleSaveSpaceDetails = (e: React.FormEvent) => {
		e.preventDefault()
		const cleanName = spaceName.trim()
		if (!cleanName) return
		hapticTap()
		onUpdateSpace?.({ name: cleanName, description: spaceDesc.trim() })
		setEditingSpace(false)
	}

	const handlePersonaSubmit = async (e: React.FormEvent) => {
		e.preventDefault()
		setSavingPersona(true)
		setPersonaError(null)
		try {
			await onSavePersona({
				title: title.trim() || defaultTitle,
				mood: mood.trim(),
				tag: tag.trim().replace(/^@+/, ''),
				is_anonymous: isAnonymous,
			})
			hapticTap()
			setSavedFeedback(true)
			setTimeout(() => setSavedFeedback(false), 1800)
		} catch (err) {
			setPersonaError(err instanceof Error ? err.message : 'Could not save persona')
		} finally {
			setSavingPersona(false)
		}
	}

	return (
		<div
			data-no-pane-swipe="true"
			onClick={onClose}
			className="fixed inset-0 z-50 bg-black/60 flex items-end justify-center p-0"
		>
			<div
				onClick={(e) => e.stopPropagation()}
				style={{
					transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : undefined,
				}}
				className={`relative w-full max-w-lg h-[84dvh] rounded-t-3xl bg-[var(--c-chrome)] shadow-[0_-18px_48px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden ${
					dragOffsetY > 0 ? '' : 'transition-transform duration-200 ease-out'
				}`}
			>
				{/* Swipe-down Drag Handle (no X button — swipe down or tap outside) */}
				<div
					onTouchStart={(e) => handleTouchStart(e, true)}
					onTouchMove={handleTouchMove}
					onTouchEnd={handleTouchEnd}
					className="pt-3 pb-2 flex justify-center shrink-0 cursor-grab active:cursor-grabbing"
				>
					<span className="w-11 h-1.5 rounded-full bg-[var(--c-ink-body)]/20" />
				</div>

				{/* Scrollable Content */}
				<div
					ref={scrollRef}
					onTouchStart={(e) => handleTouchStart(e, false)}
					onTouchMove={handleTouchMove}
					onTouchEnd={handleTouchEnd}
					className="flex-1 overflow-y-auto no-scrollbar pb-24"
				>
					{tab === 'space' ? (
						<div>
							{/* Full-Clarity Realm Cover Hero (zero dark shadow over image) */}
							<div className="w-full">
								<div className="relative h-48 w-full overflow-hidden">
									<img
										src={realm.coverUrl}
										alt={realm.name}
										className="w-full h-full object-cover"
									/>
								</div>

								{/* Centered Space Orb overlapping cleanly below cover */}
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
								{/* Space Description / Role-Based Edit */}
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
											<button
												type="button"
												onClick={() => setEditingSpace(false)}
												className="px-4 py-2 rounded-xl bg-[var(--c-surface-3)] text-[13px] font-semibold text-[var(--c-ink-body)] cursor-pointer"
											>
												Cancel
											</button>
											<button
												type="submit"
												className="px-4 py-2 rounded-xl bg-[var(--c-accent)] text-[var(--c-bg)] text-[13px] font-bold cursor-pointer"
											>
												Save
											</button>
										</div>
									</form>
								) : (
									<div className="rounded-2xl bg-[var(--c-surface-2)] p-4 flex items-start justify-between gap-3">
										<p className="text-[14px] text-[var(--c-ink-body)]/90 leading-relaxed">
											{space.description || realm.description || 'A quiet Space for conversation and shared files.'}
										</p>
										{canEditSpace && (
											<button
												type="button"
												onClick={() => setEditingSpace(true)}
												className="px-3 py-1.5 rounded-xl bg-[var(--c-surface-3)] hover:bg-[#1c382d] text-[13px] font-semibold text-[var(--c-ink)] shrink-0 cursor-pointer transition"
											>
												Edit
											</button>
										)}
									</div>
								)}

								{/* Real Counts Only */}
								<div className="grid grid-cols-2 gap-2.5">
									<div className="rounded-2xl bg-[var(--c-surface-2)] p-3.5 text-center">
										<div className="text-[20px] font-bold text-[var(--c-ink)]">
											{realm.spaces.length}
											<span className="text-[13px] font-normal text-[var(--c-ink-muted)]">/{MAX_FREE_SPACES_PER_REALM}</span>
										</div>
										<div className="text-[12px] text-[var(--c-ink-muted)] mt-0.5">Spaces</div>
									</div>
									<div className="rounded-2xl bg-[var(--c-surface-2)] p-3.5 text-center">
										<div className="text-[20px] font-bold text-[var(--c-ink)]">
											{realMemberCount ?? 1}
										</div>
										<div className="text-[12px] text-[var(--c-ink-muted)] mt-0.5">Members</div>
									</div>
								</div>

								{/* Members & Invites */}
								{(onInviteSpaceMembers || onInviteRealmMembers) && (
									<div className="flex flex-wrap items-center gap-2">
										{onInviteSpaceMembers && (
											<button
												type="button"
												onClick={() => {
													hapticTap()
													onClose()
													onInviteSpaceMembers()
												}}
												className="flex-1 min-w-[140px] py-2.5 px-3.5 rounded-2xl bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] text-[13px] font-bold transition cursor-pointer"
											>
												Add Space Members
											</button>
										)}
										{onInviteRealmMembers && !realm.isDirect && (
											<button
												type="button"
												onClick={() => {
													hapticTap()
													onClose()
													onInviteRealmMembers()
												}}
												className="flex-1 min-w-[140px] py-2.5 px-3.5 rounded-2xl bg-[var(--c-surface-2)] text-[var(--c-accent)] hover:bg-[var(--c-surface-3)] text-[13px] font-semibold transition cursor-pointer"
											>
												Realm Members
											</button>
										)}
									</div>
								)}

								{/* All Spaces in Realm */}
								<div className="space-y-2.5">
									<div className="flex items-center justify-between">
										<div className="text-[14px] font-semibold text-[var(--c-ink-body)]">
											Spaces in {realm.name}
										</div>
										{onCreateSpace && (
											<button
												type="button"
												onClick={() => {
													onClose()
													onCreateSpace()
												}}
												className="px-3 py-1.5 rounded-xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[13px] font-semibold text-[var(--c-accent)] cursor-pointer transition"
											>
												+ New Space
											</button>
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
						/* Tab 2: Realm/Space Persona (Title + Mood + Tag + Anonymous) */
						<form onSubmit={handlePersonaSubmit} className="px-5 pt-2 pb-5 space-y-5">
							<div>
								<h2 className="text-[20px] font-bold text-[var(--c-ink)]">Your Persona</h2>
								<p className="text-[13px] text-[var(--c-ink-muted)]">
									How you appear in {realm.name} / {space.name}
								</p>
							</div>

							{/* Live Preview Card */}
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

							{/* Title */}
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

							{/* Mood */}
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

							{/* Tag */}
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

							{/* Anonymous Toggle */}
							<label className="flex items-center justify-between rounded-2xl bg-[var(--c-surface-2)] px-4 py-3.5 cursor-pointer">
								<div>
									<div className="text-[15px] font-semibold text-[var(--c-ink)]">Appear Anonymous</div>
									<div className="text-[13px] text-[var(--c-ink-muted)]">Hide your title &amp; tag in this Space</div>
								</div>
								<input
									type="checkbox"
									checked={isAnonymous}
									onChange={(e) => setIsAnonymous(e.target.checked)}
									className="w-5 h-5 accent-[var(--c-accent)]"
								/>
							</label>

							{personaError && (
								<div className="rounded-xl  px-4 py-2.5 text-[13px] text-red-300">
									{personaError}
								</div>
							)}

							<button
								type="submit"
								disabled={savingPersona}
								className="w-full py-3.5 rounded-2xl bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] disabled:opacity-45 text-[15px] font-bold transition cursor-pointer"
							>
								{savingPersona ? 'Saving…' : savedFeedback ? 'Persona Saved' : 'Save Persona'}
							</button>
						</form>
					) : (
						<div className="px-5 pt-4 space-y-5">
							<div className="text-center space-y-1">
								<h2 className="text-[20px] font-bold text-[var(--c-ink)] tracking-tight">Realm Settings</h2>
								<p className="text-[13px] text-[var(--c-ink-muted)]">
									Curator controls for {realm.name}
								</p>
							</div>

							{/* Ghost Visibility Setting */}
							<button
								type="button"
								onClick={() => void handleToggleGhosts()}
								disabled={savingGhosts}
								className="w-full rounded-2xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] px-4 py-3.5 flex items-center justify-between gap-3 text-left transition cursor-pointer"
							>
								<div className="min-w-0">
									<div className="text-[15px] font-semibold text-[var(--c-ink)]">Allow Ghosts</div>
									<div className="text-[12px] text-[var(--c-ink-muted)] leading-snug mt-0.5">
										Realm members can observe Spaces they haven&apos;t joined yet, without being able to converse
									</div>
								</div>
								<span
									className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
										allowGhosts ? 'bg-[var(--c-accent)] justify-end' : 'bg-[var(--c-coffee)] justify-start'
									}`}
								>
									<span className="w-5 h-5 rounded-full bg-[var(--c-bg)]" />
								</span>
							</button>

							{/* Realm Name & Description */}
							<form onSubmit={handleSaveRealmSettings} className="rounded-2xl bg-[var(--c-surface-2)] p-4 space-y-3">
								<div className="space-y-1.5">
									<label className="text-[13px] font-semibold text-[var(--c-ink-body)]">Realm Name</label>
									<input
										type="text"
										value={realmNameInput}
										onChange={(e) => setRealmNameInput(e.target.value)}
										maxLength={48}
										className="w-full rounded-xl bg-[var(--c-bg)] px-3.5 py-2.5 text-[15px] text-[var(--c-ink)] focus:outline-none"
									/>
								</div>
								<div className="space-y-1.5">
									<label className="text-[13px] font-semibold text-[var(--c-ink-body)]">Description</label>
									<textarea
										value={realmDescInput}
										onChange={(e) => setRealmDescInput(e.target.value)}
										rows={2}
										maxLength={180}
										className="w-full rounded-xl bg-[var(--c-bg)] px-3.5 py-2.5 text-[15px] text-[var(--c-ink)] resize-none focus:outline-none"
									/>
								</div>
								<button
									type="submit"
									disabled={savingRealm}
									className="w-full py-3 rounded-xl bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] disabled:opacity-50 text-[14px] font-bold transition cursor-pointer"
								>
									{savingRealm ? 'Saving…' : 'Save Realm Settings'}
								</button>
							</form>
						</div>
					)}
				</div>

				{/* Floating Bottom Toggle Bar (Space <-> Persona <-> Curator Realm Settings) */}
				<div className="pointer-events-none absolute inset-x-0 bottom-0 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 px-5 bg-gradient-to-t from-[var(--c-chrome)] via-[var(--c-chrome)]/95 to-transparent flex justify-center">
					<div className="pointer-events-auto flex items-center gap-1 p-1.5 rounded-full bg-[var(--c-surface-2)] shadow-2xl shadow-black/80">
						<button
							type="button"
							onClick={() => {
								hapticTap()
								setTab('space')
							}}
							className={`px-4 py-2 rounded-full text-[13px] font-semibold transition cursor-pointer ${
								tab === 'space' ? 'bg-[var(--c-accent)] text-[var(--c-bg)]' : 'text-[var(--c-ink-body)]/80 hover:text-[var(--c-ink)]'
							}`}
						>
							Details
						</button>
						<button
							type="button"
							onClick={() => {
								hapticTap()
								setTab('persona')
							}}
							className={`px-4 py-2 rounded-full text-[13px] font-semibold transition cursor-pointer ${
								tab === 'persona' ? 'bg-[var(--c-accent)] text-[var(--c-bg)]' : 'text-[var(--c-ink-body)]/80 hover:text-[var(--c-ink)]'
							}`}
						>
							Persona
						</button>
						{canEditSpace && !realm.isDirect && (
							<button
								type="button"
								onClick={() => {
									hapticTap()
									setTab('realm')
								}}
								className={`px-4 py-2 rounded-full text-[13px] font-semibold transition cursor-pointer ${
									tab === 'realm' ? 'bg-[var(--c-accent)] text-[var(--c-bg)]' : 'text-[var(--c-ink-body)]/80 hover:text-[var(--c-ink)]'
								}`}
							>
								Settings
							</button>
						)}
					</div>
				</div>
			</div>
		</div>
	)
}
