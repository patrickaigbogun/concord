import { CONCORD_CONFIG, isTauri } from './config'
import { getValidAccessToken, refreshSession } from './auth'

export type EchoPolicy = 'space_only' | 'realm_only' | 'universal'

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

export interface ApiReaction {
	id?: string
	message_id: string
	emoji: string
	user_id?: string
	count?: number
	created_at?: string
}

export interface ApiAuthor {
	id?: string
	username?: string
	display_name?: string
	avatar_url?: string | null
}

export interface ApiMessage {
	id: string
	space_id: string
	author_id: string
	author?: ApiAuthor
	author_name?: string
	author_handle?: string
	author_avatar?: string | null
	content: string
	type?: string
	reply_to_id?: string | null
	reactions?: ApiReaction[]
	is_encrypted?: boolean
	mls_epoch?: number | null
	mls_kind?: 'application' | 'commit' | string | null
	inserted_at?: string
	created_at?: string
	updated_at?: string
}

export interface ApiPost {
	id: string
	space_id: string
	author_id?: string
	author?: ApiAuthor
	author_name?: string
	author_handle?: string
	title: string
	body: string
	excerpt?: string
	echo_policy?: EchoPolicy | string
	echo_count?: number
	comment_count?: number
	published_at?: string
	inserted_at?: string
	created_at?: string
}

export interface ApiComment {
	id: string
	post_id: string
	author_id?: string
	author?: ApiAuthor
	author_name?: string
	author_handle?: string
	content: string
	inserted_at?: string
	created_at?: string
}

export interface ApiFileAsset {
	id: string
	space_id: string
	filename: string
	content_type: string
	size_bytes: number
	url: string
	inserted_at?: string
	created_at?: string
}

export interface CreateRealmParams {
	name: string
	slug: string
	description?: string
	icon_url?: string
	banner_url?: string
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

export interface FetchMessagesOptions {
	before?: string
	limit?: number
}

export interface SendMessageParams {
	content: string
	reply_to_id?: string
	type?: string
	is_encrypted?: boolean
	mls_epoch?: number
	mls_kind?: 'application' | 'commit' | string
}

export interface CreatePostParams {
	title: string
	body: string
	echo_policy?: EchoPolicy | string
}

export interface RegisterFileAssetParams {
	filename: string
	content_type: string
	size_bytes: number
	url: string
}

export class ApiError extends Error {
	readonly status: number
	readonly details?: unknown

	constructor(message: string, status: number, details?: unknown) {
		super(message)
		this.name = 'ApiError'
		this.status = status
		this.details = details
	}
}

function buildUrl(path: string, query?: Record<string, string | number | undefined>): string {
	const base = CONCORD_CONFIG.gatewayUrl.replace(/\/+$/, '')
	const normalizedPath = path.startsWith('/') ? path : `/${path}`
	const url = new URL(`${base}${normalizedPath}`)
	if (query) {
		for (const [key, value] of Object.entries(query)) {
			if (value !== undefined && value !== '') {
				url.searchParams.set(key, String(value))
			}
		}
	}
	return url.toString()
}

async function gatewayRequest<T>(
	method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
	path: string,
	options?: {
		query?: Record<string, string | number | undefined>
		body?: unknown
	},
): Promise<T> {
	const accessToken = await getValidAccessToken()
	const headers: Record<string, string> = {
		Accept: 'application/json',
	}

	if (accessToken) {
		headers.Authorization = `Bearer ${accessToken}`
	}

	let serializedBody: string | undefined
	if (options?.body !== undefined) {
		headers['Content-Type'] = 'application/json'
		serializedBody = JSON.stringify(options.body)
	}

	const url = buildUrl(path, options?.query)
	let resp = await fetch(url, {
		method,
		headers,
		body: serializedBody,
	})

	if (resp.status === 401 && isTauri() && accessToken) {
		const refreshed = await refreshSession()
		if (refreshed?.access_token) {
			headers.Authorization = `Bearer ${refreshed.access_token}`
			resp = await fetch(url, {
				method,
				headers,
				body: serializedBody,
			})
		}
	}

	if (!resp.ok) {
		let message = `Request failed (${resp.status})`
		let details: unknown
		const text = await resp.text().catch(() => '')
		if (text) {
			try {
				const parsed = JSON.parse(text)
				details = parsed
				if (parsed?.error || parsed?.message) {
					message = parsed.error || parsed.message
				} else if (parsed?.errors && typeof parsed.errors === 'object') {
					const first = Object.entries(parsed.errors as Record<string, unknown>)[0]
					if (first) {
						const val = Array.isArray(first[1]) ? first[1][0] : first[1]
						message = `${first[0]}: ${String(val)}`
					}
				}
			} catch {
				message = text
			}
		}
		throw new ApiError(message, resp.status, details)
	}

	if (resp.status === 204) {
		return undefined as T
	}

	const text = await resp.text()
	if (!text) {
		return undefined as T
	}

	return JSON.parse(text) as T
}

function unwrapList<T>(payload: T[] | { data?: T[] } | null | undefined): T[] {
	if (Array.isArray(payload)) return payload
	if (payload && Array.isArray(payload.data)) return payload.data
	return []
}

function unwrapItem<T>(payload: T | { data: T }): T {
	if (payload && typeof payload === 'object' && 'data' in payload && (payload as { data?: T }).data !== undefined) {
		return (payload as { data: T }).data
	}
	return payload as T
}

// ---------------------------------------------------------------------------
// Realms
// ---------------------------------------------------------------------------

export async function fetchRealms(): Promise<ApiRealm[]> {
	const res = await gatewayRequest<ApiRealm[] | { data?: ApiRealm[] }>('GET', '/api/v1/realms')
	return unwrapList(res)
}

export async function createRealm(params: CreateRealmParams): Promise<ApiRealm> {
	const res = await gatewayRequest<ApiRealm | { data: ApiRealm }>('POST', '/api/v1/realms', {
		body: params,
	})
	return unwrapItem(res)
}

// ---------------------------------------------------------------------------
// Spaces & Contextual Identity
// ---------------------------------------------------------------------------

export async function fetchSpaces(realmId?: string): Promise<ApiSpace[]> {
	const res = await gatewayRequest<ApiSpace[] | { data?: ApiSpace[] }>('GET', '/api/v1/spaces', {
		query: realmId ? { realm_id: realmId } : undefined,
	})
	return unwrapList(res)
}

export async function createSpace(params: CreateSpaceParams): Promise<ApiSpace> {
	const res = await gatewayRequest<ApiSpace | { data: ApiSpace }>('POST', '/api/v1/spaces', {
		body: params,
	})
	return unwrapItem(res)
}

export async function joinSpace(spaceId: string, tag?: string): Promise<ApiSpaceMembership> {
	const res = await gatewayRequest<ApiSpaceMembership | { data: ApiSpaceMembership }>(
		'POST',
		`/api/v1/spaces/${encodeURIComponent(spaceId)}/join`,
		{
			body: tag ? { tag } : {},
		},
	)
	return unwrapItem(res)
}

export interface ApiUserLookup {
	id: string
	username: string
	display_name?: string | null
	avatar_url?: string | null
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

export async function fetchPendingInvites(): Promise<ApiPendingInvite[]> {
	const res = await gatewayRequest<ApiPendingInvite[] | { data?: ApiPendingInvite[] }>('GET', '/api/v1/invites')
	return unwrapList(res)
}

export async function acceptRealmInvite(realmId: string): Promise<{ accepted: boolean; realm?: ApiRealm }> {
	return gatewayRequest<{ accepted: boolean; realm?: ApiRealm }>(
		'POST',
		`/api/v1/invites/${encodeURIComponent(realmId)}/accept`,
		{ body: {} },
	)
}

export async function declineRealmInvite(realmId: string): Promise<{ declined: boolean }> {
	return gatewayRequest<{ declined: boolean }>(
		'POST',
		`/api/v1/invites/${encodeURIComponent(realmId)}/decline`,
		{ body: {} },
	)
}

export async function lookupUserByUsername(username: string): Promise<ApiUserLookup | null> {
	const clean = username.trim().replace(/^@/, '')
	if (!clean) return null
	try {
		const res = await gatewayRequest<ApiUserLookup | { data: ApiUserLookup }>(
			'GET',
			`/api/v1/users/by-username/${encodeURIComponent(clean)}`,
		)
		return unwrapItem(res)
	} catch (err) {
		if (err instanceof ApiError && err.status === 404) return null
		throw err
	}
}

export async function updateRealmSettings(
	realmId: string,
	params: { allow_ghosts?: boolean; name?: string; description?: string },
): Promise<ApiRealm> {
	const res = await gatewayRequest<ApiRealm | { data: ApiRealm }>(
		'PATCH',
		`/api/v1/realms/${encodeURIComponent(realmId)}`,
		{ body: params },
	)
	return unwrapItem(res)
}

export async function fetchRealmMembers(realmId: string): Promise<ApiMemberRecord[]> {
	const res = await gatewayRequest<ApiMemberRecord[] | { data?: ApiMemberRecord[] }>(
		'GET',
		`/api/v1/realms/${encodeURIComponent(realmId)}/members`,
	)
	return unwrapList(res)
}

export async function inviteRealmMember(
	realmId: string,
	params: { username?: string; user_id?: string; is_curator?: boolean },
): Promise<ApiMemberRecord> {
	const res = await gatewayRequest<ApiMemberRecord | { data: ApiMemberRecord }>(
		'POST',
		`/api/v1/realms/${encodeURIComponent(realmId)}/invite`,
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
		`/api/v1/realms/${encodeURIComponent(realmId)}/members/${encodeURIComponent(userId)}`,
		{ body: params },
	)
	return unwrapItem(res)
}

export async function removeRealmMember(realmId: string, userId: string): Promise<void> {
	await gatewayRequest<unknown>(
		'DELETE',
		`/api/v1/realms/${encodeURIComponent(realmId)}/members/${encodeURIComponent(userId)}`,
	)
}

export async function fetchSpaceMembers(spaceId: string): Promise<ApiMemberRecord[]> {
	const res = await gatewayRequest<ApiMemberRecord[] | { data?: ApiMemberRecord[] }>(
		'GET',
		`/api/v1/spaces/${encodeURIComponent(spaceId)}/members`,
	)
	return unwrapList(res)
}

export async function inviteSpaceMember(
	spaceId: string,
	params: { username?: string; user_id?: string; is_curator?: boolean; tag?: string },
): Promise<ApiMemberRecord> {
	const res = await gatewayRequest<ApiMemberRecord | { data: ApiMemberRecord }>(
		'POST',
		`/api/v1/spaces/${encodeURIComponent(spaceId)}/invite`,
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
		`/api/v1/spaces/${encodeURIComponent(spaceId)}/members/${encodeURIComponent(userId)}`,
		{ body: params },
	)
	return unwrapItem(res)
}

export async function removeSpaceMember(spaceId: string, userId: string): Promise<void> {
	await gatewayRequest<unknown>(
		'DELETE',
		`/api/v1/spaces/${encodeURIComponent(spaceId)}/members/${encodeURIComponent(userId)}`,
	)
}

export async function updateSpaceIdentity(
	spaceId: string,
	params: UpdateSpaceIdentityParams,
): Promise<ApiSpaceMembership> {
	const res = await gatewayRequest<ApiSpaceMembership | { data: ApiSpaceMembership }>(
		'PUT',
		`/api/v1/spaces/${encodeURIComponent(spaceId)}/identity`,
		{
			body: params,
		},
	)
	return unwrapItem(res)
}

// ---------------------------------------------------------------------------
// Messages & Reactions
// ---------------------------------------------------------------------------

export async function fetchMessages(
	spaceId: string,
	opts?: FetchMessagesOptions,
): Promise<ApiMessage[]> {
	const res = await gatewayRequest<ApiMessage[] | { data?: ApiMessage[] }>(
		'GET',
		`/api/v1/spaces/${encodeURIComponent(spaceId)}/messages`,
		{
			query: opts ? { before: opts.before, limit: opts.limit } : undefined,
		},
	)
	return unwrapList(res)
}

export async function sendMessage(
	spaceId: string,
	params: SendMessageParams,
): Promise<ApiMessage> {
	const res = await gatewayRequest<ApiMessage | { data: ApiMessage }>(
		'POST',
		`/api/v1/spaces/${encodeURIComponent(spaceId)}/messages`,
		{
			body: params,
		},
	)
	return unwrapItem(res)
}

export async function addReaction(messageId: string, emoji: string): Promise<ApiReaction> {
	const res = await gatewayRequest<ApiReaction | { data: ApiReaction }>(
		'POST',
		`/api/v1/messages/${encodeURIComponent(messageId)}/reactions`,
		{
			body: { emoji },
		},
	)
	return unwrapItem(res)
}

export async function removeReaction(messageId: string, emoji: string): Promise<void> {
	await gatewayRequest<void>(
		'DELETE',
		`/api/v1/messages/${encodeURIComponent(messageId)}/reactions`,
		{
			query: { emoji },
		},
	)
}

// ---------------------------------------------------------------------------
// Posts, Echoes & Comments
// ---------------------------------------------------------------------------

export async function fetchPosts(spaceId: string): Promise<ApiPost[]> {
	const res = await gatewayRequest<ApiPost[] | { data?: ApiPost[] }>(
		'GET',
		`/api/v1/spaces/${encodeURIComponent(spaceId)}/posts`,
	)
	return unwrapList(res)
}

export async function createPost(spaceId: string, params: CreatePostParams): Promise<ApiPost> {
	const res = await gatewayRequest<ApiPost | { data: ApiPost }>(
		'POST',
		`/api/v1/spaces/${encodeURIComponent(spaceId)}/posts`,
		{
			body: params,
		},
	)
	return unwrapItem(res)
}

export async function echoPost(postId: string, destinationSpaceId: string): Promise<ApiPost> {
	const res = await gatewayRequest<ApiPost | { data: ApiPost }>(
		'POST',
		`/api/v1/posts/${encodeURIComponent(postId)}/echo`,
		{
			body: { destination_space_id: destinationSpaceId },
		},
	)
	return unwrapItem(res)
}

export async function fetchComments(postId: string): Promise<ApiComment[]> {
	const res = await gatewayRequest<ApiComment[] | { data?: ApiComment[] }>(
		'GET',
		`/api/v1/posts/${encodeURIComponent(postId)}/comments`,
	)
	return unwrapList(res)
}

export async function createComment(postId: string, content: string): Promise<ApiComment> {
	const res = await gatewayRequest<ApiComment | { data: ApiComment }>(
		'POST',
		`/api/v1/posts/${encodeURIComponent(postId)}/comments`,
		{
			body: { content },
		},
	)
	return unwrapItem(res)
}

// ---------------------------------------------------------------------------
// Files & Media
// ---------------------------------------------------------------------------

export async function fetchFiles(spaceId: string): Promise<ApiFileAsset[]> {
	const res = await gatewayRequest<ApiFileAsset[] | { data?: ApiFileAsset[] }>(
		'GET',
		`/api/v1/spaces/${encodeURIComponent(spaceId)}/files`,
	)
	return unwrapList(res)
}

export async function fetchMedia(spaceId: string): Promise<ApiFileAsset[]> {
	const res = await gatewayRequest<ApiFileAsset[] | { data?: ApiFileAsset[] }>(
		'GET',
		`/api/v1/spaces/${encodeURIComponent(spaceId)}/media`,
	)
	return unwrapList(res)
}

export async function registerFileAsset(
	spaceId: string,
	asset: RegisterFileAssetParams,
): Promise<ApiFileAsset> {
	const res = await gatewayRequest<ApiFileAsset | { data: ApiFileAsset }>(
		'POST',
		`/api/v1/spaces/${encodeURIComponent(spaceId)}/files`,
		{
			body: asset,
		},
	)
	return unwrapItem(res)
}

// ---------------------------------------------------------------------------
// MLS Delivery Service (E2EE)
// ---------------------------------------------------------------------------

export interface ApiUploadKeyPackagesResponse {
	uploaded?: number
	count?: number
}

export interface ApiKeyPackageCount {
	count: number
}

export interface ApiClaimedKeyPackage {
	id: string
	user_id: string
	device_id?: string | null
	cipher_suite?: string
	key_package_b64: string
	package_b64?: string
	created_at?: string
}

export interface ApiMlsWelcomeInput {
	recipient_id: string
	welcome_b64: string
}

export interface ApiMlsCommitResult {
	id?: string
	space_id?: string
	epoch: number
	message_id?: string
	welcomes_sent?: number
}

export interface ApiMlsWelcome {
	id: string
	space_id: string
	sender_id?: string
	recipient_id?: string
	welcome_b64: string
	epoch?: number
	inserted_at?: string
	created_at?: string
}

export async function uploadKeyPackages(
	packages: string[],
	cipherSuite: string,
	deviceId?: string,
): Promise<ApiUploadKeyPackagesResponse> {
	const res = await gatewayRequest<ApiUploadKeyPackagesResponse | { data: ApiUploadKeyPackagesResponse }>(
		'POST',
		'/api/v1/mls/key-packages',
		{
			body: {
				packages,
				cipher_suite: cipherSuite,
				...(deviceId ? { device_id: deviceId } : {}),
			},
		},
	)
	return unwrapItem(res)
}

export async function getKeyPackageCount(): Promise<ApiKeyPackageCount> {
	const res = await gatewayRequest<ApiKeyPackageCount | { data: ApiKeyPackageCount }>(
		'GET',
		'/api/v1/mls/key-packages/count',
	)
	return unwrapItem(res)
}

export async function claimKeyPackage(userId: string): Promise<ApiClaimedKeyPackage> {
	const res = await gatewayRequest<ApiClaimedKeyPackage | { data: ApiClaimedKeyPackage }>(
		'POST',
		'/api/v1/mls/key-packages/claim',
		{
			body: { user_id: userId },
		},
	)
	return unwrapItem(res)
}

export async function publishMlsCommit(
	spaceId: string,
	commitB64: string,
	epoch: number,
	welcomes?: ApiMlsWelcomeInput[],
): Promise<ApiMlsCommitResult> {
	const res = await gatewayRequest<ApiMlsCommitResult | { data: ApiMlsCommitResult }>(
		'POST',
		`/api/v1/spaces/${encodeURIComponent(spaceId)}/mls/commits`,
		{
			body: {
				commit_b64: commitB64,
				epoch,
				...(welcomes && welcomes.length > 0 ? { welcomes } : {}),
			},
		},
	)
	return unwrapItem(res)
}

export async function fetchPendingWelcomes(): Promise<ApiMlsWelcome[]> {
	const res = await gatewayRequest<ApiMlsWelcome[] | { data?: ApiMlsWelcome[] }>(
		'GET',
		'/api/v1/mls/welcomes',
	)
	return unwrapList(res)
}

export async function ackWelcome(welcomeId: string): Promise<void> {
	await gatewayRequest<unknown>(
		'POST',
		`/api/v1/mls/welcomes/${encodeURIComponent(welcomeId)}/ack`,
		{
			body: {},
		},
	)
}
