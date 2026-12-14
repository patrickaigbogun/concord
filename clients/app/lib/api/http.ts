import { createPie, type PieResponse } from '@dex/pie'
import { CONCORD_CONFIG, isTauri } from '../config'
import { getValidAccessToken, refreshSession } from '../auth'

const DEFAULT_TIMEOUT_MS = 15_000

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

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export interface GatewayRequestOptions {
	query?: Record<string, string | number | undefined>
	body?: unknown
	timeoutMs?: number
	signal?: AbortSignal
}

async function authFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
	let resp = await globalThis.fetch(input, init)

	const headers = new Headers(init?.headers)
	const hadAuth = headers.has('authorization')

	if (resp.status === 401 && isTauri() && hadAuth) {
		const refreshed = await refreshSession()
		if (refreshed?.access_token) {
			headers.set('Authorization', `Bearer ${refreshed.access_token}`)
			resp = await globalThis.fetch(input, {
				...init,
				headers,
			})
		}
	}

	return resp
}

const gatewayClient = createPie({
	baseUrl: CONCORD_CONFIG.gatewayUrl.replace(/\/+$/, ''),
	prefix: '/api/v1',
	headers: async () => {
		const headers: Record<string, string> = {
			Accept: 'application/json',
		}
		const accessToken = await getValidAccessToken()
		if (accessToken) {
			headers.Authorization = `Bearer ${accessToken}`
		}
		return headers
	},
	fetch: authFetch,
	retry: {
		retries: 2,
		minDelayMs: 150,
		maxDelayMs: 1500,
	},
})

function sanitizeQuery(
	query?: Record<string, string | number | undefined>,
): Record<string, string | number> | undefined {
	if (!query) return undefined
	const cleaned: Record<string, string | number> = {}
	let hasEntries = false
	for (const [key, value] of Object.entries(query)) {
		if (value !== undefined && value !== '') {
			cleaned[key] = value
			hasEntries = true
		}
	}
	return hasEntries ? cleaned : undefined
}

async function extractErrorPayload(
	status: number,
	rawError: unknown,
): Promise<{ message: string; details?: unknown }> {
	let message = `Request failed (${status})`
	let parsed: unknown = rawError

	if (typeof Blob !== 'undefined' && rawError instanceof Blob) {
		const text = await rawError.text().catch(() => '')
		if (!text) return { message }
		try {
			parsed = JSON.parse(text)
		} catch {
			return { message: text }
		}
	} else if (typeof rawError === 'string') {
		if (!rawError) return { message }
		try {
			parsed = JSON.parse(rawError)
		} catch {
			return { message: rawError }
		}
	}

	if (parsed && typeof parsed === 'object') {
		const record = parsed as Record<string, unknown>
		if (typeof record.error === 'string' && record.error) {
			message = record.error
		} else if (typeof record.message === 'string' && record.message) {
			message = record.message
		} else if (record.errors && typeof record.errors === 'object') {
			const first = Object.entries(record.errors as Record<string, unknown>)[0]
			if (first) {
				const val = Array.isArray(first[1]) ? first[1][0] : first[1]
				message = `${first[0]}: ${String(val)}`
			}
		}
		return { message, details: parsed }
	}

	return { message }
}

export async function gatewayRequest<T>(
	method: HttpMethod,
	segments: string[],
	options?: GatewayRequestOptions,
): Promise<T> {
	const verb = method.toLowerCase() as Lowercase<HttpMethod>
	const route = (gatewayClient as unknown as (...args: string[]) => Record<string, (opts?: unknown) => Promise<PieResponse<T>>>)(...segments)

	const supportsTimeout = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
	const timeoutMs = options?.timeoutMs ?? (supportsTimeout ? DEFAULT_TIMEOUT_MS : undefined)

	const res = await route[verb]({
		query: sanitizeQuery(options?.query),
		body: options?.body,
		timeoutMs,
		signal: options?.signal,
	})

	if (res.status === 0 && !res.response) {
		if (res.error instanceof Error) throw res.error
		throw new ApiError('Network request failed', 0, res.error)
	}

	if (!res.ok) {
		const { message, details } = await extractErrorPayload(res.status, res.error)
		throw new ApiError(message, res.status, details)
	}

	if (res.status === 204 || res.data === null || res.data === undefined) {
		return undefined as T
	}

	if (typeof Blob !== 'undefined' && res.data instanceof Blob) {
		const text = await res.data.text()
		if (!text) return undefined as T
		return JSON.parse(text) as T
	}

	if (typeof res.data === 'string') {
		if (!res.data) return undefined as T
		try {
			return JSON.parse(res.data) as T
		} catch {
			return res.data as T
		}
	}

	return res.data
}

export function unwrapList<T>(payload: T[] | { data?: T[] } | null | undefined): T[] {
	if (Array.isArray(payload)) return payload
	if (payload && Array.isArray(payload.data)) return payload.data
	return []
}

export function unwrapItem<T>(payload: T | { data: T }): T {
	if (payload && typeof payload === 'object' && 'data' in payload && (payload as { data?: T }).data !== undefined) {
		return (payload as { data: T }).data
	}
	return payload as T
}
