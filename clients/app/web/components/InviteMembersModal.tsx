import { useEffect, useState } from 'react'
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
	updateSpaceMember,
	type ApiMemberRecord,
	type ApiUserLookup,
} from '../../lib/api'
import { hapticTap } from '../../lib/haptics'
import { Avatar, BottomSheet, Button } from './reuse'

export interface InviteTarget {
	kind: 'realm' | 'space'
	id: string
	name: string
	realmId?: string
}

interface InviteMembersModalProps {
	target: InviteTarget
	currentUserId?: string
	onClose: () => void
}

export function InviteMembersModal({ target, currentUserId, onClose }: InviteMembersModalProps) {
	const [query, setQuery] = useState('')
	const [searching, setSearching] = useState(false)
	const [foundUser, setFoundUser] = useState<ApiUserLookup | null>(null)
	const [notFoundHandle, setNotFoundHandle] = useState<string | null>(null)
	const [asCurator, setAsCurator] = useState(false)
	const [invitingId, setInvitingId] = useState<string | null>(null)
	const [members, setMembers] = useState<ApiMemberRecord[]>([])
	const [realmMembers, setRealmMembers] = useState<ApiMemberRecord[]>([])
	const [loadingMembers, setLoadingMembers] = useState(true)

	const loadMembers = async () => {
		setLoadingMembers(true)
		try {
			if (target.kind === 'realm') {
				setMembers(await fetchRealmMembers(target.id))
			} else {
				const [spaceList, parentList] = await Promise.all([
					fetchSpaceMembers(target.id),
					target.realmId ? fetchRealmMembers(target.realmId).catch(() => []) : Promise.resolve([]),
				])
				setMembers(spaceList)
				setRealmMembers(parentList)
			}
		} catch {
			// Ignore in demo/offline mode
		} finally {
			setLoadingMembers(false)
		}
	}

	useEffect(() => {
		void loadMembers()
	}, [target.kind, target.id, target.realmId])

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
			toast.success(`Invited @${username} to ${target.name}`)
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

	return (
		<BottomSheet
			onClose={onClose}
			title={`Add to ${target.name}`}
			heightClassName="h-[48vh] min-h-[350px] max-h-[60vh] sm:h-auto sm:max-h-[76vh]"
			maxWidthClassName="sm:max-w-md"
		>
			<div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 pt-2.5 pb-5 space-y-4">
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

					{foundUser && (
						<div className="rounded-2xl bg-[var(--c-surface-2)] p-3 flex items-center justify-between gap-3">
							<div className="flex items-center gap-2.5 min-w-0">
								<Avatar src={foundUser.avatar_url} name={foundUser.display_name || foundUser.username} />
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
										<Button
											variant={asCurator ? 'coffee' : 'ghost'}
											size="sm"
											onClick={() => setAsCurator((v) => !v)}
											className={asCurator ? 'text-[var(--c-accent)]' : ''}
										>
											{asCurator ? 'Curator' : 'Member'}
										</Button>
										<Button
											size="sm"
											disabled={invitingId === foundUser.id}
											onClick={() => void handleInviteUser(foundUser.id, foundUser.username)}
										>
											{invitingId === foundUser.id ? 'Adding…' : 'Invite'}
										</Button>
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
										<Button
											size="sm"
											disabled={invitingId === rm.user_id}
											onClick={() => void handleInviteUser(rm.user_id, uname, false)}
											className="shrink-0"
										>
											Add
										</Button>
									</div>
								)
							})}
						</div>
					</div>
				)}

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
												<Button
													variant="secondary"
													size="sm"
													onClick={() => void handleToggleCurator(m)}
													className="text-[11px] text-[var(--c-accent)]"
												>
													{m.is_curator ? 'Make Member' : 'Make Curator'}
												</Button>
												<Button
													variant="danger"
													size="sm"
													onClick={() => void handleRemove(m)}
													className="text-[11px]"
												>
													Remove
												</Button>
											</div>
										)}
									</div>
								)
							})}
						</div>
					)}
				</div>
			</div>
		</BottomSheet>
	)
}
