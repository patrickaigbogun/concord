import { gatewayRequest, unwrapItem, unwrapList } from './http'
import type { ApiAuthor } from './users'

export type EchoPolicy = 'space_only' | 'realm_only' | 'universal'

export interface ApiReaction {
	id?: string
	message_id: string
	emoji: string
	user_id?: string
	count?: number
	created_at?: string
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

export interface ApiEditedMessage extends ApiMessage {
	edited_at?: string | null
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

// ---------------------------------------------------------------------------
// Messages & Reactions
// ---------------------------------------------------------------------------

export async function fetchMessages(
	spaceId: string,
	opts?: FetchMessagesOptions,
): Promise<ApiMessage[]> {
	const res = await gatewayRequest<ApiMessage[] | { data?: ApiMessage[] }>(
		'GET',
		['spaces', spaceId, 'messages'],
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
		['spaces', spaceId, 'messages'],
		{
			body: params,
		},
	)
	return unwrapItem(res)
}

export async function editMessage(messageId: string, content: string): Promise<ApiEditedMessage> {
	const res = await gatewayRequest<ApiEditedMessage | { data: ApiEditedMessage }>(
		'PATCH',
		['messages', messageId],
		{
			body: { content },
		},
	)
	return unwrapItem(res)
}

export async function addReaction(messageId: string, emoji: string): Promise<ApiReaction> {
	const res = await gatewayRequest<ApiReaction | { data: ApiReaction }>(
		'POST',
		['messages', messageId, 'reactions'],
		{
			body: { emoji },
		},
	)
	return unwrapItem(res)
}

export async function removeReaction(messageId: string, emoji: string): Promise<void> {
	await gatewayRequest<void>(
		'DELETE',
		['messages', messageId, 'reactions'],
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
		['spaces', spaceId, 'posts'],
	)
	return unwrapList(res)
}

export async function createPost(spaceId: string, params: CreatePostParams): Promise<ApiPost> {
	const res = await gatewayRequest<ApiPost | { data: ApiPost }>(
		'POST',
		['spaces', spaceId, 'posts'],
		{
			body: params,
		},
	)
	return unwrapItem(res)
}

export async function echoPost(postId: string, destinationSpaceId: string): Promise<ApiPost> {
	const res = await gatewayRequest<ApiPost | { data: ApiPost }>(
		'POST',
		['posts', postId, 'echo'],
		{
			body: { destination_space_id: destinationSpaceId },
		},
	)
	return unwrapItem(res)
}

export async function fetchComments(postId: string): Promise<ApiComment[]> {
	const res = await gatewayRequest<ApiComment[] | { data?: ApiComment[] }>(
		'GET',
		['posts', postId, 'comments'],
	)
	return unwrapList(res)
}

export async function createComment(postId: string, content: string): Promise<ApiComment> {
	const res = await gatewayRequest<ApiComment | { data: ApiComment }>(
		'POST',
		['posts', postId, 'comments'],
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
		['spaces', spaceId, 'files'],
	)
	return unwrapList(res)
}

export async function fetchMedia(spaceId: string): Promise<ApiFileAsset[]> {
	const res = await gatewayRequest<ApiFileAsset[] | { data?: ApiFileAsset[] }>(
		'GET',
		['spaces', spaceId, 'media'],
	)
	return unwrapList(res)
}

export async function registerFileAsset(
	spaceId: string,
	asset: RegisterFileAssetParams,
): Promise<ApiFileAsset> {
	const res = await gatewayRequest<ApiFileAsset | { data: ApiFileAsset }>(
		'POST',
		['spaces', spaceId, 'files'],
		{
			body: asset,
		},
	)
	return unwrapItem(res)
}
