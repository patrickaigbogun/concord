import type { ApiPendingInvite } from '../../lib/api'
import { hapticTap } from '../../lib/haptics'

interface EmptyRealmsViewProps {
	loadingRealms: boolean
	pendingInvites: ApiPendingInvite[]
	onAcceptInvite: (realmId: string) => void
	onDeclineInvite: (realmId: string) => void
	onCreateRealm: () => void
	onOpenRealms: () => void
}

export function EmptyRealmsView({
	loadingRealms,
	pendingInvites,
	onAcceptInvite,
	onDeclineInvite,
	onCreateRealm,
	onOpenRealms,
}: EmptyRealmsViewProps) {
	return (
		<div className="flex-1 flex flex-col items-center justify-center px-6 text-center space-y-5">
			<svg className="w-12 h-12 text-[var(--c-accent)]" viewBox="0 0 100 100" fill="none" aria-label="Concord">
				<g transform="translate(10 0)">
					<path d="M 68 22 A 38 38 0 1 0 68 78" stroke="currentColor" strokeWidth="12" strokeLinecap="round" />
					<circle cx="50" cy="50" r="16" stroke="currentColor" strokeWidth="10" />
				</g>
			</svg>
			<div className="space-y-1.5 max-w-xs">
				<h2 className="text-[22px] font-bold text-[var(--c-ink)] font-heading">
					{loadingRealms ? 'Loading your Realms…' : 'No Realms yet'}
				</h2>
				<p className="text-[14px] text-[var(--c-ink-muted)]">
					{loadingRealms
						? 'Syncing your spaces from Concord.'
						: 'Create your first Realm to start writing and sharing.'}
				</p>
			</div>

			{!loadingRealms && pendingInvites.length > 0 && (
				<div className="w-full max-w-xs space-y-2 text-left">
					<div className="text-[12px] font-semibold text-[var(--c-accent)] text-center">
						You have {pendingInvites.length} pending {pendingInvites.length === 1 ? 'invite' : 'invites'}
					</div>
					{pendingInvites.map((inv) => (
						<div
							key={inv.realm_id}
							className="rounded-2xl bg-[var(--c-surface-2)] p-3 flex items-center justify-between gap-2.5"
						>
							<div className="min-w-0">
								<div className="text-[14px] font-semibold text-[var(--c-ink)] truncate">
									{inv.realm?.name || 'Realm'}
								</div>
								<div className="text-[11px] text-[var(--c-ink-muted)]">
									{inv.is_curator ? 'Curator' : 'Member'}
								</div>
							</div>
							<div className="flex items-center gap-1.5 shrink-0">
								<button
									type="button"
									onClick={() => onAcceptInvite(inv.realm_id)}
									className="px-3 py-1.5 rounded-xl bg-[var(--c-accent)] text-[var(--c-bg)] text-[12px] font-bold cursor-pointer"
								>
									Accept
								</button>
								<button
									type="button"
									onClick={() => onDeclineInvite(inv.realm_id)}
									className="px-2.5 py-1.5 rounded-xl bg-[var(--c-coffee)] text-[var(--c-ink-body)] text-[12px] font-semibold cursor-pointer"
								>
									Decline
								</button>
							</div>
						</div>
					))}
				</div>
			)}

			{!loadingRealms && (
				<div className="flex flex-wrap items-center justify-center gap-3">
					<button
						type="button"
						onClick={() => {
							hapticTap()
							onCreateRealm()
						}}
						className="px-6 py-3 rounded-full bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] text-[14px] font-bold transition cursor-pointer"
					>
						Create your first Realm
					</button>
					<button
						type="button"
						onClick={() => {
							hapticTap()
							onOpenRealms()
						}}
						className="px-5 py-3 rounded-full bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[var(--c-ink-body)] text-[14px] font-semibold transition cursor-pointer lg:hidden"
					>
						Open Realms
					</button>
				</div>
			)}
		</div>
	)
}
