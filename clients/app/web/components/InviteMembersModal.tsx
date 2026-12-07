import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import {
	fetchRealmMembers,
	fetchSpaceMembers,
	inviteRealmMember,
	inviteSpaceMember,
	lookupUserByUsername,
	removeRealmMember,
	removeSpaceMember,
	updateRealmMember,
	updateRealmSettings,
	updateSpaceMember,
	type ApiMemberRecord,
	type ApiUserLookup,
} from '../../lib/api'
import { hapticTap } from '../../lib/haptics'
import { safeMediaUrl } from '../../lib/url'

export interface InviteTarget {
	kind: 'realm' | 'space'
	id: string
	name: string
	realmId?: string
	allowGhosts?: boolean
}

interface InviteMembersModalProps {
	target: InviteTarget
	currentUserId?: string
	onGhostsChange?: (realmId: string, allowGhosts: boolean) => void
	onClose: () => void
}

export function InviteMembersModal({
	target,
	currentUserId,
	onGhostsChange,
	onClose,
}: InviteMembersModalProps) {
	const [query, setQuery] = useState('')
	const [searching, setSearching] = useState(false)
	const [foundUser, setFoundUser] = useState<ApiUserLookup | null>(null)
	const [notFoundHandle, setNotFoundHandle] = useState<string | null>(null)
	const [asCurator, setAsCurator] = useState(false)
	const [invitingId, setInvitingId] = useState<string | null>(null)

	const [members, setMembers] = useState<ApiMemberRecord[]>([])
	const [realmMembers, setRealmMembers] = useState<ApiMemberRecord[]>([])
	const [loadingMembers, setLoadingMembers] = useState(true)
	const [allowGhosts, setAllowGhosts] = useState(Boolean(target.allowGhosts))
	const [savingGhosts, setSavingGhosts] = useState(false)

	const dragStartYRef = useRef<number | null>(null)
	const [dragOffsetY, setDragOffsetY] = useState(0)

	const loadMembers = async () => {
		setLoadingMembers(true)
		try {
			if (target.kind === 'realm') {
				const list = await fetchRealmMembers(target.id)
				setMembers(list)
			} else {
				const [spaceList, parentList] = await Promise.all([
					fetchSpaceMembers(target.id),
					target.realmId ? fetchRealmMembers(target.realmId).catch(() => []) : Promise.resolve([]),
				])
				setMembers(spaceList)
				setRealmMembers(parentList)
			}
		} catch {
			// Keep empty state gracefully if demo or offline
		} finally {
			setLoadingMembers(false)
		}
	}

	useEffect(() => {
		void loadMembers()
	}, [target.kind, target.id, target.realmId])

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') onClose()
		}
		window.addEventListener('keydown', onKey)
		return () => window.removeEventListener('keydown', onKey)
	}, [onClose])

	useEffect(() => {
		const handle = query.trim().replace(/^@/, '')
		if (handle.length < 2) {
			setFoundUser(null)
			setNotFoundHandle(null)
			setSearching(false)
			return
		}
		let cancelled = false
		setSearching(true)
		const timer = setTimeout(async () => {
			try {
				const user = await lookupUserByUsername(handle)
				if (cancelled) return
				setFoundUser(user)
				setNotFoundHandle(user ? null : handle)
			} catch {
				if (cancelled) return
				setFoundUser(null)
				setNotFoundHandle(handle)
			} finally {
				if (!cancelled) setSearching(false)
			}
		}, 260)

		return () => {
			cancelled = true
			clearTimeout(timer)
		}
	}, [query])

	const memberIds = new Set(members.map((m) => m.user_id))
	const addableRealmMembers =
		target.kind === 'space'
			? realmMembers.filter((rm) => rm.status === 'admitted' && !memberIds.has(rm.user_id))
			: []

	const handleInviteUser = async (userId: string, username: string, curatorFlag = asCurator) => {
		if (invitingId) return
		setInvitingId(userId)
		hapticTap()
		try {
			if (target.kind === 'realm') {
				await inviteRealmMember(target.id, { user_id: userId, is_curator: curatorFlag })
			} else {
				await inviteSpaceMember(target.id, { user_id: userId, is_curator: curatorFlag })
			}
			toast.success(`Added @${username} to ${target.name}`)
			setQuery('')
			setFoundUser(null)
			setNotFoundHandle(null)
			setAsCurator(false)
			await loadMembers()
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Could not invite member')
		} finally {
			setInvitingId(null)
		}
	}

	const handleToggleCurator = async (member: ApiMemberRecord) => {
		hapticTap()
		const next = !member.is_curator
		try {
			if (target.kind === 'realm') {
				await updateRealmMember(target.id, member.user_id, { is_curator: next })
			} else {
				await updateSpaceMember(target.id, member.user_id, { is_curator: next })
			}
			setMembers((prev) =>
				prev.map((m) => (m.user_id === member.user_id ? { ...m, is_curator: next } : m))
			)
			toast.success(next ? 'Promoted to Curator' : 'Changed to Member')
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Could not update role')
		}
	}

	const handleRemove = async (member: ApiMemberRecord) => {
		hapticTap()
		try {
			if (target.kind === 'realm') {
				await removeRealmMember(target.id, member.user_id)
			} else {
				await removeSpaceMember(target.id, member.user_id)
			}
			setMembers((prev) => prev.filter((m) => m.user_id !== member.user_id))
			toast.success('Member removed')
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Could not remove member')
		}
	}

	const handleToggleGhosts = async () => {
		if (target.kind !== 'realm' || savingGhosts) return
		const next = !allowGhosts
		setAllowGhosts(next)
		setSavingGhosts(true)
		hapticTap()
		try {
			await updateRealmSettings(target.id, { allow_ghosts: next })
			onGhostsChange?.(target.id, next)
			toast.success(next ? 'Ghosts can now observe Spaces' : 'Spaces hidden from non-members')
		} catch (err) {
			setAllowGhosts(!next)
			toast.error(err instanceof Error ? err.message : 'Could not update Ghost setting')
		} finally {
			setSavingGhosts(false)
		}
	}

	return (
		<div
			onClick={onClose}
			className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
		>
			<div
				onClick={(e) => e.stopPropagation()}
				style={{
					transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : undefined,
					transition: dragOffsetY === 0 ? 'transform 200ms ease-out' : 'none',
				}}
				className="w-full sm:max-w-md h-[48vh] min-h-[350px] max-h-[60vh] sm:h-auto sm:max-h-[76vh] rounded-t-[26px] sm:rounded-3xl bg-[var(--c-chrome)] shadow-2xl flex flex-col overflow-hidden"
			>
				{/* Drag Handle (Mobile) */}
				<div
					onTouchStart={(e) => {
						dragStartYRef.current = e.touches[0].clientY
					}}
					onTouchMove={(e) => {
						if (dragStartYRef.current === null) return
						const dy = e.touches[0].clientY - dragStartYRef.current
						if (dy > 0) setDragOffsetY(dy)
					}}
					onTouchEnd={() => {
						if (dragOffsetY > 80) {
							hapticTap()
							onClose()
						}
						setDragOffsetY(0)
						dragStartYRef.current = null
					}}
					className="pt-3 pb-1 flex flex-col items-center shrink-0 cursor-grab active:cursor-grabbing"
				>
					<div className="w-10 h-1 rounded-full bg-[var(--c-accent)]/25 sm:hidden mb-2.5" />
					<h2 className="text-[17px] font-bold tracking-tight text-[var(--c-ink)] font-heading text-center px-5 truncate max-w-full">
						Add to {target.name}
					</h2>
				</div>

				{/* Scrollable Body */}
				<div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 pt-2.5 pb-5 space-y-4">
					{/* Username Lookup Input */}
					<div className="space-y-2.5">
						<div className="flex items-center gap-2 rounded-2xl bg-[var(--c-coffee)] px-3.5 py-2.5">
							<span className="text-[15px] font-semibold text-[var(--c-accent)]/70 select-none">@</span>
							<input
								type="text"
								value={query}
								onChange={(e) => setQuery(e.target.value)}
								placeholder="Look up by username…"
								autoComplete="off"
								autoCapitalize="none"
								spellCheck={false}
								className="flex-1 min-w-0 bg-transparent text-[15px] text-[var(--c-ink)] placeholder:text-[var(--c-ink-muted)] focus:outline-none"
							/>
							{searching && (
								<span className="text-[11px] font-medium text-[var(--c-accent)]/65 shrink-0">Searching…</span>
							)}
						</div>

						{/* Lookup Result Card */}
						{foundUser && (
							<div className="rounded-2xl bg-[var(--c-surface-2)] p-3 flex items-center justify-between gap-3">
								<div className="flex items-center gap-2.5 min-w-0">
									{safeMediaUrl(foundUser.avatar_url) ? (
										<img
											src={safeMediaUrl(foundUser.avatar_url)!}
											alt={foundUser.display_name || foundUser.username}
											className="w-9 h-9 rounded-full object-cover shrink-0"
										/>
									) : (
										<div className="w-9 h-9 rounded-full bg-[var(--c-coffee)] text-[var(--c-ink)] flex items-center justify-center text-[13px] font-bold shrink-0">
											{(foundUser.display_name || foundUser.username || '?')[0]?.toUpperCase()}
										</div>
									)}
									<div className="min-w-0">
										<div className="text-[14px] font-semibold text-[var(--c-ink)] truncate">
											{foundUser.display_name || foundUser.username}
										</div>
										<div className="text-[12px] text-[var(--c-ink-muted)] truncate">@{foundUser.username}</div>
									</div>
								</div>

								<div className="flex items-center gap-1.5 shrink-0">
									{memberIds.has(foundUser.id) ? (
										<span className="text-[12px] font-semibold text-[var(--c-accent)]/70 px-2.5 py-1">Added</span>
									) : (
										<>
											<button
												type="button"
												onClick={() => setAsCurator((v) => !v)}
												className={`px-2.5 py-1.5 rounded-xl text-[12px] font-semibold transition cursor-pointer ${
													asCurator
														? 'bg-[var(--c-coffee)] text-[var(--c-accent)]'
														: 'bg-black/25 text-[var(--c-ink-muted)] hover:text-[var(--c-ink)]'
												}`}
											>
												{asCurator ? 'Curator' : 'Member'}
											</button>
											<button
												type="button"
												disabled={invitingId === foundUser.id}
												onClick={() => void handleInviteUser(foundUser.id, foundUser.username)}
												className="px-3.5 py-1.5 rounded-xl bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] disabled:opacity-60 text-[13px] font-bold transition cursor-pointer"
											>
												{invitingId === foundUser.id ? 'Adding…' : 'Invite'}
											</button>
										</>
									)}
								</div>
							</div>
						)}

						{notFoundHandle && !searching && (
							<div className="text-[12px] text-[var(--c-ink-muted)] px-1">
								No Concord account found for @{notFoundHandle}.
							</div>
						)}
					</div>

					{/* Realm Setting: Ghost Visibility */}
					{target.kind === 'realm' && (
						<button
							type="button"
							onClick={() => void handleToggleGhosts()}
							disabled={savingGhosts}
							className="w-full rounded-2xl bg-[var(--c-surface-1)] hover:bg-[var(--c-surface-2)] px-3.5 py-3 flex items-center justify-between gap-3 text-left transition cursor-pointer"
						>
							<div className="min-w-0">
								<div className="text-[14px] font-semibold text-[var(--c-ink)]">Allow Ghosts</div>
								<div className="text-[12px] text-[var(--c-ink-muted)] leading-snug">
									Realm members can observe Spaces they haven&apos;t joined, without conversing
								</div>
							</div>
							<span
								className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
									allowGhosts ? 'bg-[var(--c-accent)] justify-end' : 'bg-[var(--c-coffee)] justify-start'
								}`}
							>
								<span className="w-5 h-5 rounded-full bg-[var(--c-bg)]" />
							</span>
						</button>
					)}

					{/* Quick Add from Realm Members (when inviting to a Space inside a Realm) */}
					{addableRealmMembers.length > 0 && (
						<div className="space-y-2">
							<div className="text-[12px] font-semibold text-[var(--c-ink-muted)] px-0.5">From this Realm</div>
							<div className="space-y-1.5">
								{addableRealmMembers.map((rm) => {
									const uname = rm.user?.username || 'member'
									const dname = rm.user?.display_name || uname
									return (
										<div
											key={rm.user_id}
											className="rounded-xl bg-[var(--c-surface-1)] px-3 py-2 flex items-center justify-between gap-2.5"
										>
											<div className="min-w-0">
												<div className="text-[13px] font-semibold text-[var(--c-ink)] truncate">{dname}</div>
												<div className="text-[11px] text-[var(--c-ink-muted)] truncate">@{uname}</div>
											</div>
											<button
												type="button"
												disabled={invitingId === rm.user_id}
												onClick={() => void handleInviteUser(rm.user_id, uname, false)}
												className="px-3 py-1.5 rounded-xl bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] text-[12px] font-bold transition cursor-pointer shrink-0"
											>
												Add
											</button>
										</div>
									)
								})}
							</div>
						</div>
					)}

					{/* Current Members & Curators */}
					<div className="space-y-2">
						<div className="text-[12px] font-semibold text-[var(--c-ink-muted)] px-0.5">
							{loadingMembers ? 'Loading members…' : `Members (${members.length})`}
						</div>
						{!loadingMembers && members.length > 0 && (
							<div className="space-y-1.5">
								{members.map((m) => {
									const uname = m.user?.username || 'user'
									const dname = m.user?.display_name || uname
									const isSelf = currentUserId && m.user_id === currentUserId
									return (
										<div
											key={m.user_id}
											className="rounded-xl bg-[var(--c-surface-1)] px-3 py-2 flex items-center justify-between gap-2.5"
										>
											<div className="min-w-0">
												<div className="text-[13px] font-semibold text-[var(--c-ink)] truncate">
													{dname}
													{isSelf ? ' (You)' : ''}
												</div>
												<div className="text-[11px] text-[var(--c-ink-muted)] truncate">
													@{uname} · {m.is_curator ? 'Curator' : 'Member'}
												</div>
											</div>
											{!isSelf && (
												<div className="flex items-center gap-1.5 shrink-0">
													<button
														type="button"
														onClick={() => void handleToggleCurator(m)}
														className="px-2.5 py-1 rounded-lg bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[11px] font-semibold text-[var(--c-accent)] cursor-pointer"
													>
														{m.is_curator ? 'Make Member' : 'Make Curator'}
													</button>
													<button
														type="button"
														onClick={() => void handleRemove(m)}
														className="px-2 py-1 rounded-lg bg-black/25 hover:bg-red-500/20 text-[11px] font-semibold text-[var(--c-ink-muted)] hover:text-red-300 cursor-pointer"
													>
														Remove
													</button>
												</div>
											)}
										</div>
									)
								})}
							</div>
						)}
					</div>
				</div>
			</div>
		</div>
	)
}
