import { ApiError, type ApiMessage } from './api'
import { getSession } from './auth'
import { CONCORD_CONFIG } from './config'

export interface ApiEditedMessage extends ApiMessage {
	edited_at?: string | null
}

/**
 * Updates an existing message's text content (author-only).
 * Kept in its own module so message mutations stay decoupled from auth/api core.
 */
export async function editMessage(messageId: string, content: string): Promise<ApiEditedMessage> {
	const session = getSession()
	const base = CONCORD_CONFIG.gatewayUrl.replace(/\/+$/, '')
	const headers: Record<string, string> = {
		Accept: 'application/json',
		'Content-Type': 'application/json',
	}
	if (session?.access_token) {
		headers.Authorization = `Bearer ${session.access_token}`
	}

	const resp = await fetch(`${base}/api/v1/messages/${encodeURIComponent(messageId)}`, {
		method: 'PATCH',
		headers,
		body: JSON.stringify({ content }),
	})

	if (!resp.ok) {
		let message = `Could not edit message (${resp.status})`
		let details: unknown
		const text = await resp.text().catch(() => '')
		if (text) {
			try {
				const parsed = JSON.parse(text)
				details = parsed
				if (parsed?.error || parsed?.message) {
					message = parsed.error || parsed.message
				}
			} catch {
				message = text
			}
		}
		throw new ApiError(message, resp.status, details)
	}

	return (await resp.json()) as ApiEditedMessage
}
