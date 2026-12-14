import { ApiError, gatewayRequest, unwrapItem } from './http'

export interface ApiAuthor {
	id?: string
	username?: string
	display_name?: string
	avatar_url?: string | null
}

export interface ApiUserLookup {
	id: string
	username: string
	display_name?: string | null
	avatar_url?: string | null
}

export async function lookupUserByUsername(username: string): Promise<ApiUserLookup | null> {
	const clean = username.trim().replace(/^@/, '')
	if (!clean) return null
	try {
		const res = await gatewayRequest<ApiUserLookup | { data: ApiUserLookup }>(
			'GET',
			['users', 'by-username', clean],
		)
		return unwrapItem(res)
	} catch (err) {
		if (err instanceof ApiError && err.status === 404) return null
		throw err
	}
}
