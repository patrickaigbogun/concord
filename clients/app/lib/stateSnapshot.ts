import type { ChatMessage, Realm } from './types'

export interface WorkspaceSnapshot {
	realms: Realm[]
	activeRealmId: string
	activeSpaceId: string
	messagesBySpace: Record<string, ChatMessage[]>
	savedAt: number
}

const SNAPSHOT_PREFIX = 'concord_workspace_snapshot_v1_'
const MAX_MESSAGES_PER_SPACE = 40

function storageKey(userId: string): string {
	return `${SNAPSHOT_PREFIX}${userId}`
}

export function loadWorkspaceSnapshot(userId?: string | null): WorkspaceSnapshot | null {
	if (typeof window === 'undefined' || !userId) return null
	try {
		const raw = window.localStorage.getItem(storageKey(userId))
		if (!raw) return null
		const parsed = JSON.parse(raw) as Partial<WorkspaceSnapshot>
		if (!Array.isArray(parsed.realms) || parsed.realms.length === 0) return null
		return {
			realms: parsed.realms,
			activeRealmId: typeof parsed.activeRealmId === 'string' ? parsed.activeRealmId : parsed.realms[0].id,
			activeSpaceId:
				typeof parsed.activeSpaceId === 'string'
					? parsed.activeSpaceId
					: parsed.realms[0].spaces?.[0]?.id || '',
			messagesBySpace:
				parsed.messagesBySpace && typeof parsed.messagesBySpace === 'object'
					? parsed.messagesBySpace
					: {},
			savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
		}
	} catch {
		return null
	}
}

export function saveWorkspaceSnapshot(
	userId: string,
	snapshot: Omit<WorkspaceSnapshot, 'savedAt'>
): void {
	if (typeof window === 'undefined' || !userId) return
	if (!snapshot.realms || snapshot.realms.length === 0) return
	try {
		const trimmedMessages: Record<string, ChatMessage[]> = {}
		for (const [spaceId, list] of Object.entries(snapshot.messagesBySpace)) {
			if (!Array.isArray(list) || list.length === 0) continue
			trimmedMessages[spaceId] = list
				.filter((m) => !m.id.startsWith('tmp-') && !(m.attachment?.url || '').startsWith('blob:'))
				.slice(-MAX_MESSAGES_PER_SPACE)
		}
		const payload: WorkspaceSnapshot = {
			realms: snapshot.realms,
			activeRealmId: snapshot.activeRealmId,
			activeSpaceId: snapshot.activeSpaceId,
			messagesBySpace: trimmedMessages,
			savedAt: Date.now(),
		}
		window.localStorage.setItem(storageKey(userId), JSON.stringify(payload))
	} catch {
		// Ignore quota errors
	}
}

export function clearWorkspaceSnapshot(userId?: string | null): void {
	if (typeof window === 'undefined') return
	try {
		if (userId) {
			window.localStorage.removeItem(storageKey(userId))
			return
		}
		for (let i = window.localStorage.length - 1; i >= 0; i--) {
			const k = window.localStorage.key(i)
			if (k && k.startsWith(SNAPSHOT_PREFIX)) {
				window.localStorage.removeItem(k)
			}
		}
	} catch {
		// ignore
	}
}
