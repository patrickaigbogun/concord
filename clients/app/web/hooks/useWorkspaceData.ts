import { useEffect, useState } from 'react'
import { useQuery } from '@dex/router/client'
import { createSpace, fetchFiles, fetchMedia, fetchMessages, fetchRealms, fetchSpaces, type ApiMessage } from '../../lib/api'
import { clearSession, getSession, listenForTauriDeepLink, type ConcordSession } from '../../lib/auth'
import { INITIAL_FILES, INITIAL_MESSAGES, INITIAL_REALMS } from '../../lib/demo'
import {
	isLiveId,
	mapApiFile,
	mapApiMessage,
	mapApiRealm,
	mapApiSpace,
} from '../../lib/mappers'
import {
	clearWorkspaceSnapshot,
	loadWorkspaceSnapshot,
	saveWorkspaceSnapshot,
} from '../../lib/stateSnapshot'
import type { ChatMessage, FileAsset, Realm, Space } from '../../lib/types'
import type { SpacePersonaState } from '../components/SpaceDetailsDrawer'
import { appToast } from '../components/ToastProvider'
import { resetSharedE2eeSession, useE2eeSession, type E2eeSessionApi } from './useE2eeSession'
import { usePendingInvites } from './usePendingInvites'

interface UseWorkspaceDataOptions {
	/** Called when the conversation pane should come into focus (realm selected / invite accepted). */
	onFocusConversation: () => void
}

function readBootState() {
	const session = getSession()
	const snapshot = session?.user?.id ? loadWorkspaceSnapshot(session.user.id) : null
	const startInDemo =
		!session &&
		typeof window !== 'undefined' &&
		new URLSearchParams(window.location.search).get('demo') === '1'
	return { session, snapshot, startInDemo }
}

/**
 * Maps historical Space messages and decrypts any E2EE payloads in order,
 * filtering out internal MLS commit/proposal frames from the visible stream.
 */
export async function hydrateSpaceMessages(
	spaceId: string,
	apiMsgs: ApiMessage[],
	currentUserId: string | undefined,
	decryptIncoming: E2eeSessionApi['decryptIncoming'],
): Promise<ChatMessage[]> {
	const byId = new Map(apiMsgs.map((m) => [m.id, m]))
	const hydrated: ChatMessage[] = []

	for (const apiMsg of apiMsgs) {
		const mapped = mapApiMessage(apiMsg, currentUserId, byId)

		if (mapped.mlsKind === 'commit' || apiMsg.mls_kind === 'commit') {
			if (mapped.isEncrypted) {
				await decryptIncoming(spaceId, mapped).catch(() => null)
			}
			continue
		}

		if (mapped.isEncrypted) {
			const plaintext = await decryptIncoming(spaceId, mapped)
			if (plaintext === null) continue
			hydrated.push({ ...mapped, content: plaintext })
			continue
		}

		hydrated.push(mapped)
	}

	return hydrated
}

/**
 * Source of truth for the signed-in workspace: session, Realms/Spaces, messages, files,
 * personas and invites. Boots instantly from the local snapshot, then syncs in the background.
 */
export function useWorkspaceData({ onFocusConversation }: UseWorkspaceDataOptions) {
	const query = useQuery()
	const [boot] = useState(readBootState)

	const [session, setSession] = useState<ConcordSession | null>(boot.session)
	const [demoMode, setDemoMode] = useState(boot.startInDemo)
	const [loadingRealms, setLoadingRealms] = useState(false)
	const [syncTick, setSyncTick] = useState(0)

	const [realms, setRealms] = useState<Realm[]>(
		boot.startInDemo ? INITIAL_REALMS : boot.snapshot?.realms || []
	)
	const [activeRealmId, setActiveRealmId] = useState(
		boot.startInDemo ? INITIAL_REALMS[0].id : boot.snapshot?.activeRealmId || ''
	)
	const [selectedSpaceId, setActiveSpaceId] = useState(
		boot.startInDemo ? INITIAL_REALMS[0].spaces[0].id : boot.snapshot?.activeSpaceId || ''
	)

	const [messagesBySpace, setMessagesBySpace] = useState<Record<string, ChatMessage[]>>(
		boot.startInDemo ? INITIAL_MESSAGES : boot.snapshot?.messagesBySpace || {}
	)
	const [filesBySpace, setFilesBySpace] = useState<Record<string, FileAsset[]>>(
		boot.startInDemo ? INITIAL_FILES : {}
	)
	const [personasBySpace, setPersonasBySpace] = useState<Record<string, SpacePersonaState>>({})

	const activeRealm: Realm | undefined = realms.find((r) => r.id === activeRealmId) || realms[0]
	const activeSpace: Space | undefined = activeRealm
		? activeRealm.spaces.find((s) => s.id === selectedSpaceId) || activeRealm.spaces[0]
		: undefined
	const activeSpaceId = activeSpace?.id || ''

	const activePersona: SpacePersonaState = (activeSpaceId && personasBySpace[activeSpaceId]) || {
		title: session?.user.display_name || 'You',
		mood: '',
		tag: session?.user.username || '',
		is_anonymous: false,
	}

	const enterDemoMode = () => {
		setDemoMode(true)
		setRealms(INITIAL_REALMS)
		setActiveRealmId(INITIAL_REALMS[0].id)
		setActiveSpaceId(INITIAL_REALMS[0].spaces[0].id)
		setMessagesBySpace(INITIAL_MESSAGES)
		setFilesBySpace(INITIAL_FILES)
	}

	const resetWorkspace = () => {
		setDemoMode(false)
		setRealms([])
		setActiveRealmId('')
		setActiveSpaceId('')
		setMessagesBySpace({})
		setFilesBySpace({})
	}

	const signOut = () => {
		resetSharedE2eeSession()
		clearWorkspaceSnapshot(session?.user.id)
		clearSession()
		setSession(null)
		resetWorkspace()
		setPersonasBySpace({})
	}

	const e2ee = useE2eeSession({
		currentUser: session?.user,
		isDemo: demoMode || session?.user.username?.toLowerCase() === 'demo',
	})

	const selectRealm = (realmId: string) => {
		const target = realms.find((r) => r.id === realmId)
		if (!target) return
		setActiveRealmId(target.id)
		setActiveSpaceId(target.spaces[0].id)
		onFocusConversation()
	}

	const { pendingInvites, acceptInvite, declineInvite } = usePendingInvites({
		session,
		syncTick,
		onAccepted: (realmId) => {
			setSyncTick((n) => n + 1)
			setActiveRealmId(realmId)
			onFocusConversation()
		},
	})

	// Session: initial read + deep-link sign-in on desktop/mobile shells
	useEffect(() => {
		setSession(getSession())

		let cancelled = false
		let unlisten: (() => void) | undefined
		listenForTauriDeepLink((s) => setSession(s)).then((fn) => {
			if (cancelled) fn()
			else unlisten = fn
		})
		return () => {
			cancelled = true
			unlisten?.()
		}
	}, [])

	// Hydrate Realms & Spaces when signed in (the demo account loads the demo workspace)
	useEffect(() => {
		if (!session?.access_token) return
		if (session.user.username?.toLowerCase() === 'demo') {
			enterDemoMode()
			return
		}
		let cancelled = false
		setDemoMode(false)
		setLoadingRealms(true)

		;(async () => {
			try {
				const apiRealms = await fetchRealms()
				if (cancelled) return

				if (!apiRealms.length) {
					resetWorkspace()
					return
				}

				const hydrated: Realm[] = await Promise.all(
					apiRealms.map(async (r) => {
						try {
							let spaceList = await fetchSpaces(r.id)
							if (spaceList.length === 0) {
								try {
									spaceList = [
										await createSpace({
											realm_id: r.id,
											name: 'General',
											slug: 'general',
											kind: 'community',
										}),
									]
								} catch {
									// leave empty if the user lacks permission to create a space
								}
							}
							return mapApiRealm(r, spaceList.map((sp, i) => mapApiSpace(sp, i)))
						} catch {
							return mapApiRealm(r, [])
						}
					})
				)
				if (cancelled) return

				const qRealm = query.get('realm')
				const qSpace = query.get('space')
				const realmFromQuery = qRealm
					? hydrated.find((r) => r.id === qRealm || r.slug === qRealm)
					: undefined

				setRealms(hydrated)
				setActiveRealmId((prevRealmId) => {
					if (realmFromQuery) return realmFromQuery.id
					const kept = prevRealmId && hydrated.find((r) => r.id === prevRealmId)
					return kept ? kept.id : hydrated[0].id
				})
				setActiveSpaceId((prevSpaceId) => {
					const targetRealm =
						realmFromQuery ||
						hydrated.find((r) => r.spaces.some((s) => s.id === prevSpaceId)) ||
						hydrated[0]
					const spaceFromQuery = qSpace
						? targetRealm.spaces.find((s) => s.id === qSpace || s.slug === qSpace)
						: undefined
					if (spaceFromQuery) return spaceFromQuery.id
					const kept = prevSpaceId && targetRealm.spaces.find((s) => s.id === prevSpaceId)
					return kept ? kept.id : targetRealm.spaces[0]?.id || ''
				})
			} catch (err) {
				if (!cancelled) {
					appToast.error(err instanceof Error ? err.message : 'Could not load Realms')
				}
			} finally {
				if (!cancelled) setLoadingRealms(false)
			}
		})()

		return () => {
			cancelled = true
		}
	}, [session?.access_token, session?.user.username, syncTick])

	// Silently refresh when returning from the background
	useEffect(() => {
		if (typeof document === 'undefined' || !session?.access_token) return
		const onVisible = () => {
			if (document.visibilityState === 'visible') setSyncTick((n) => n + 1)
		}
		document.addEventListener('visibilitychange', onVisible)
		return () => document.removeEventListener('visibilitychange', onVisible)
	}, [session?.access_token])

	// Persist a snapshot so the next launch resumes instantly
	useEffect(() => {
		if (!session?.user.id || demoMode || realms.length === 0) return
		saveWorkspaceSnapshot(session.user.id, {
			realms,
			activeRealmId,
			activeSpaceId: selectedSpaceId,
			messagesBySpace,
		})
	}, [session?.user.id, demoMode, realms, activeRealmId, selectedSpaceId, messagesBySpace])

	// Hydrate the active Space's messages and files
	useEffect(() => {
		if (!session?.access_token || !activeSpaceId || !isLiveId(activeSpaceId)) return
		let cancelled = false

		;(async () => {
			const [apiMsgs, apiFiles, apiMedia] = await Promise.all([
				fetchMessages(activeSpaceId).catch(() => []),
				fetchFiles(activeSpaceId).catch(() => []),
				fetchMedia(activeSpaceId).catch(() => []),
			])
			if (cancelled) return

			const hydratedMsgs = await hydrateSpaceMessages(
				activeSpaceId,
				apiMsgs,
				session.user.id,
				e2ee.decryptIncoming,
			)
			if (cancelled) return

			setMessagesBySpace((prev) => ({
				...prev,
				[activeSpaceId]: hydratedMsgs,
			}))

			const dedup = new Map<string, FileAsset>()
			for (const f of [...apiFiles, ...apiMedia]) dedup.set(f.id, mapApiFile(f))
			setFilesBySpace((prev) => ({ ...prev, [activeSpaceId]: Array.from(dedup.values()) }))
		})()

		return () => {
			cancelled = true
		}
	}, [session?.access_token, session?.user.id, activeSpaceId, e2ee.e2eeReady, e2ee.decryptIncoming])

	return {
		session,
		demoMode,
		loadingRealms,
		realms,
		setRealms,
		activeRealm,
		activeSpace,
		activeSpaceId,
		activePersona,
		messages: activeSpaceId ? messagesBySpace[activeSpaceId] || [] : [],
		spaceFiles: activeSpaceId ? filesBySpace[activeSpaceId] || [] : [],
		setActiveRealmId,
		setActiveSpaceId,
		setMessagesBySpace,
		setFilesBySpace,
		setPersonasBySpace,
		pendingInvites,
		acceptInvite,
		declineInvite,
		enterDemoMode,
		selectRealm,
		signOut,
	}
}

export type WorkspaceData = ReturnType<typeof useWorkspaceData>
