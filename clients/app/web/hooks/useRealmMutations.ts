import {
	ApiError,
	createRealm,
	createSpace,
	fetchSpaces,
	joinSpace,
	updateSpaceIdentity,
	type ApiRealm,
	type ApiSpace,
} from '../../lib/api'
import { DEFAULT_COVER, ORB_GRADIENTS, isLiveId, mapApiRealm, mapApiSpace } from '../../lib/mappers'
import type { Realm, Space } from '../../lib/types'
import type { SpacePersonaState } from '../components/SpaceDetailsDrawer'
import { appToast } from '../components/ToastProvider'
import type { WorkspaceData } from './useWorkspaceData'

type CreateRealmParams = Parameters<typeof createRealm>[0]
type CreateSpaceParams = Parameters<typeof createSpace>[0]

/**
 * Create / edit operations for Realms, Spaces and personas. Signed-in users persist to the
 * API; demo workspaces update local state only.
 */
export function useRealmMutations(data: WorkspaceData) {
	const { session, realms, activeRealm, activeSpace, setRealms, setActiveRealmId, setActiveSpaceId } = data

	const submitRealm = async (params: CreateRealmParams): Promise<ApiRealm | void> => {
		if (session?.access_token) {
			const created = await createRealm(params)
			let spaceList: ApiSpace[] = await fetchSpaces(created.id).catch(() => [])
			if (spaceList.length === 0) {
				spaceList = [
					await createSpace({ realm_id: created.id, name: 'General', slug: 'general', kind: 'community' }),
				]
			}
			const mapped = mapApiRealm(created, spaceList.map((sp, i) => mapApiSpace(sp, i)))
			setRealms((prev) => [mapped, ...prev])
			setActiveRealmId(mapped.id)
			setActiveSpaceId(mapped.spaces[0]?.id || '')
			return created
		}

		const realmId = `realm-${Date.now()}`
		const defaultSpace: Space = {
			id: `space-${Date.now()}`,
			realmId,
			name: 'General',
			slug: 'general',
			orbGradient: ORB_GRADIENTS[realms.length % ORB_GRADIENTS.length],
			kind: 'community',
		}
		const localRealm: Realm = {
			id: realmId,
			name: params.name,
			slug: params.slug,
			description: params.description,
			coverUrl: params.banner_url || DEFAULT_COVER,
			accentColor: '#8b5cf6',
			spaces: [defaultSpace],
		}
		setRealms((prev) => [localRealm, ...prev])
		setActiveRealmId(localRealm.id)
		setActiveSpaceId(defaultSpace.id)
	}

	const submitSpace = async (params: CreateSpaceParams): Promise<ApiSpace | void> => {
		if (!activeRealm) return
		const appendSpace = (space: Space) =>
			setRealms((prev) =>
				prev.map((r) => (r.id === activeRealm.id ? { ...r, spaces: [...r.spaces, space] } : r))
			)

		if (session?.access_token && isLiveId(activeRealm.id)) {
			const created = await createSpace(params)
			const mapped = mapApiSpace(created, activeRealm.spaces.length)
			appendSpace(mapped)
			setActiveSpaceId(mapped.id)
			return created
		}

		const localSpace: Space = {
			id: `space-${Date.now()}`,
			realmId: activeRealm.id,
			name: params.name,
			slug: params.slug,
			description: params.description,
			orbGradient: ORB_GRADIENTS[activeRealm.spaces.length % ORB_GRADIENTS.length],
			kind: (params.kind as Space['kind']) || 'community',
		}
		appendSpace(localSpace)
		setActiveSpaceId(localSpace.id)
	}

	const updateSpaceDetails = ({ name, description }: { name: string; description: string }) => {
		if (!activeRealm || !activeSpace) return
		setRealms((prev) =>
			prev.map((r) =>
				r.id === activeRealm.id
					? {
							...r,
							spaces: r.spaces.map((s) => (s.id === activeSpace.id ? { ...s, name, description } : s)),
						}
					: r
			)
		)
		appToast.success('Space updated')
	}

	const savePersona = async (persona: SpacePersonaState) => {
		if (!activeSpace) return
		if (session?.access_token && isLiveId(activeSpace.id)) {
			const payload = {
				tag: persona.tag || undefined,
				display_name: persona.title || undefined,
				is_anonymous: persona.is_anonymous,
			}
			try {
				await updateSpaceIdentity(activeSpace.id, payload)
			} catch (err) {
				if (!(err instanceof ApiError && err.status === 404)) throw err
				await joinSpace(activeSpace.id)
				await updateSpaceIdentity(activeSpace.id, payload)
			}
		}
		data.setPersonasBySpace((prev) => ({ ...prev, [activeSpace.id]: persona }))
	}

	return { submitRealm, submitSpace, updateSpaceDetails, savePersona }
}
