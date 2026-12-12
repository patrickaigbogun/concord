import { useEffect, useState } from 'react'
import {
	acceptRealmInvite,
	declineRealmInvite,
	fetchPendingInvites,
	type ApiPendingInvite,
} from '../../lib/api'
import type { ConcordSession } from '../../lib/auth'
import { appToast } from '../components/ToastProvider'

interface UsePendingInvitesOptions {
	session: ConcordSession | null
	/** Bumped by the workspace to force a background refresh. */
	syncTick: number
	onAccepted: (realmId: string) => void
}

const errorMessage = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback)

/** Realm invites addressed to the signed-in user, with accept / decline actions. */
export function usePendingInvites({ session, syncTick, onAccepted }: UsePendingInvitesOptions) {
	const [pendingInvites, setPendingInvites] = useState<ApiPendingInvite[]>([])

	useEffect(() => {
		if (!session?.access_token || session.user.username.toLowerCase() === 'demo') {
			setPendingInvites([])
			return
		}
		let cancelled = false
		fetchPendingInvites()
			.then((list) => {
				if (!cancelled) setPendingInvites(list)
			})
			.catch(() => {})
		return () => {
			cancelled = true
		}
	}, [session?.access_token, session?.user.username, syncTick])

	const removeInvite = (realmId: string) =>
		setPendingInvites((prev) => prev.filter((inv) => inv.realm_id !== realmId))

	const acceptInvite = async (realmId: string) => {
		try {
			const res = await acceptRealmInvite(realmId)
			removeInvite(realmId)
			appToast.success(`Joined ${res.realm?.name || 'Realm'}`)
			onAccepted(realmId)
		} catch (err) {
			appToast.error(errorMessage(err, 'Could not accept invite'))
		}
	}

	const declineInvite = async (realmId: string) => {
		try {
			await declineRealmInvite(realmId)
			removeInvite(realmId)
			appToast.success('Invite declined')
		} catch (err) {
			appToast.error(errorMessage(err, 'Could not decline invite'))
		}
	}

	return { pendingInvites, acceptInvite, declineInvite }
}
