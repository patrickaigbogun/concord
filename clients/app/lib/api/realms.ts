import { gatewayRequest, unwrapItem, unwrapList } from './http'
import type { ApiSpace } from './spaces'
import type { ApiUserLookup } from './users'

export interface ApiRealm {
	id: string
	name: string
	slug: string
	description?: string | null
	icon_url?: string | null
	banner_url?: string | null
	owner_id?: string
	created_at?: string
	updated_at?: string
	spaces?: ApiSpace[]
}

export interface CreateRealmParams {
	name: string
	slug: string
	description?: string
	icon_url?: string
	banner_url?: string
}

export interface ApiMemberRecord {
	realm_id?: string
	space_id?: string
	user_id: string
	is_curator: boolean
	status?: string
	tag?: string | null
	admitted_at?: string | null
	joined_at?: string | null
	user?: ApiUserLookup | null
}

export interface ApiPendingInvite {
	realm_id: string
	is_curator: boolean
	status: string
	invited_at?: string | null
	realm?: {
		id: string
		name: string
		slug: string
		description?: string | null
		icon_url?: string | null
		banner_url?: string | null
	} | null
}

export async function fetchRealms(): Promise<ApiRealm[]> {
	const res = await gatewayRequest<ApiRealm[] | { data?: ApiRealm[] }>('GET', ['realms'])
	return unwrapList(res)
}

export async function createRealm(params: CreateRealmParams): Promise<ApiRealm> {
	const res = await gatewayRequest<ApiRealm | { data: ApiRealm }>('POST', ['realms'], {
		body: params,
	})
	return unwrapItem(res)
}

export async function updateRealmSettings(
	realmId: string,
	params: { allow_ghosts?: boolean; name?: string; description?: string },
): Promise<ApiRealm> {
	const res = await gatewayRequest<ApiRealm | { data: ApiRealm }>(
		'PATCH',
		['realms', realmId],
		{ body: params },
	)
	return unwrapItem(res)
}

export async function fetchPendingInvites(): Promise<ApiPendingInvite[]> {
	const res = await gatewayRequest<ApiPendingInvite[] | { data?: ApiPendingInvite[] }>('GET', ['invites'])
	return unwrapList(res)
}

export async function acceptRealmInvite(realmId: string): Promise<{ accepted: boolean; realm?: ApiRealm }> {
	return gatewayRequest<{ accepted: boolean; realm?: ApiRealm }>(
		'POST',
		['invites', realmId, 'accept'],
		{ body: {} },
	)
}

export async function declineRealmInvite(realmId: string): Promise<{ declined: boolean }> {
	return gatewayRequest<{ declined: boolean }>(
		'POST',
		['invites', realmId, 'decline'],
		{ body: {} },
	)
}

export async function fetchRealmMembers(realmId: string): Promise<ApiMemberRecord[]> {
	const res = await gatewayRequest<ApiMemberRecord[] | { data?: ApiMemberRecord[] }>(
		'GET',
		['realms', realmId, 'members'],
	)
	return unwrapList(res)
}

export async function inviteRealmMember(
	realmId: string,
	params: { username?: string; user_id?: string; is_curator?: boolean },
): Promise<ApiMemberRecord> {
	const res = await gatewayRequest<ApiMemberRecord | { data: ApiMemberRecord }>(
		'POST',
		['realms', realmId, 'invite'],
		{ body: params },
	)
	return unwrapItem(res)
}

export async function updateRealmMember(
	realmId: string,
	userId: string,
	params: { is_curator?: boolean; status?: string },
): Promise<ApiMemberRecord> {
	const res = await gatewayRequest<ApiMemberRecord | { data: ApiMemberRecord }>(
		'PATCH',
		['realms', realmId, 'members', userId],
		{ body: params },
	)
	return unwrapItem(res)
}

export async function removeRealmMember(realmId: string, userId: string): Promise<void> {
	await gatewayRequest<unknown>('DELETE', ['realms', realmId, 'members', userId])
}
