import { gatewayRequest, unwrapItem, unwrapList } from './http'
import type { ApiMemberRecord } from './realms'

export interface ApiSpace {
	id: string
	realm_id: string
	name: string
	slug: string
	description?: string | null
	kind?: string
	icon_url?: string | null
	created_at?: string
	updated_at?: string
}

export interface ApiSpaceMembership {
	id?: string
	space_id: string
	user_id?: string
	tag?: string | null
	display_name?: string | null
	avatar_url?: string | null
	is_anonymous?: boolean
	role?: string
	joined_at?: string
}

export interface CreateSpaceParams {
	realm_id: string
	name: string
	slug: string
	description?: string
	kind?: string
}

export interface UpdateSpaceIdentityParams {
	tag?: string
	display_name?: string
	avatar_url?: string
	is_anonymous?: boolean
}

export async function fetchSpaces(realmId?: string): Promise<ApiSpace[]> {
	const res = await gatewayRequest<ApiSpace[] | { data?: ApiSpace[] }>('GET', ['spaces'], {
		query: realmId ? { realm_id: realmId } : undefined,
	})
	return unwrapList(res)
}

export async function createSpace(params: CreateSpaceParams): Promise<ApiSpace> {
	const res = await gatewayRequest<ApiSpace | { data: ApiSpace }>('POST', ['spaces'], {
		body: params,
	})
	return unwrapItem(res)
}

export async function joinSpace(spaceId: string, tag?: string): Promise<ApiSpaceMembership> {
	const res = await gatewayRequest<ApiSpaceMembership | { data: ApiSpaceMembership }>(
		'POST',
		['spaces', spaceId, 'join'],
		{
			body: tag ? { tag } : {},
		},
	)
	return unwrapItem(res)
}

export async function fetchSpaceMembers(spaceId: string): Promise<ApiMemberRecord[]> {
	const res = await gatewayRequest<ApiMemberRecord[] | { data?: ApiMemberRecord[] }>(
		'GET',
		['spaces', spaceId, 'members'],
	)
	return unwrapList(res)
}

export async function inviteSpaceMember(
	spaceId: string,
	params: { username?: string; user_id?: string; is_curator?: boolean; tag?: string },
): Promise<ApiMemberRecord> {
	const res = await gatewayRequest<ApiMemberRecord | { data: ApiMemberRecord }>(
		'POST',
		['spaces', spaceId, 'invite'],
		{ body: params },
	)
	return unwrapItem(res)
}

export async function updateSpaceMember(
	spaceId: string,
	userId: string,
	params: { is_curator?: boolean; tag?: string },
): Promise<ApiMemberRecord> {
	const res = await gatewayRequest<ApiMemberRecord | { data: ApiMemberRecord }>(
		'PATCH',
		['spaces', spaceId, 'members', userId],
		{ body: params },
	)
	return unwrapItem(res)
}

export async function removeSpaceMember(spaceId: string, userId: string): Promise<void> {
	await gatewayRequest<unknown>('DELETE', ['spaces', spaceId, 'members', userId])
}

export async function updateSpaceIdentity(
	spaceId: string,
	params: UpdateSpaceIdentityParams,
): Promise<ApiSpaceMembership> {
	const res = await gatewayRequest<ApiSpaceMembership | { data: ApiSpaceMembership }>(
		'PUT',
		['spaces', spaceId, 'identity'],
		{
			body: params,
		},
	)
	return unwrapItem(res)
}
