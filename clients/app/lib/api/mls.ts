import { gatewayRequest, unwrapItem, unwrapList } from './http'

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
		['mls', 'key-packages'],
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
		['mls', 'key-packages', 'count'],
	)
	return unwrapItem(res)
}

export async function claimKeyPackage(userId: string): Promise<ApiClaimedKeyPackage> {
	const res = await gatewayRequest<ApiClaimedKeyPackage | { data: ApiClaimedKeyPackage }>(
		'POST',
		['mls', 'key-packages', 'claim'],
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
		['spaces', spaceId, 'mls', 'commits'],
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
		['mls', 'welcomes'],
	)
	return unwrapList(res)
}

export async function ackWelcome(welcomeId: string): Promise<void> {
	await gatewayRequest<unknown>(
		'POST',
		['mls', 'welcomes', welcomeId, 'ack'],
		{
			body: {},
		},
	)
}
