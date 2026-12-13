import type { ApiFileAsset, ApiMessage, ApiRealm, ApiSpace } from './api'
import type { ChatMessage, FileAsset, Realm, Space } from './types'
import { isUuid, safeMediaUrl } from './url'

export const VIEW_MODE_KEY = 'concord_realms_view_mode_v2'

export const ORB_GRADIENTS = [
	'from-[#244438] to-[#172c24]',
	'from-[#524236] to-[#372c24]',
	'from-[#354c3a] to-[#233327]',
	'from-[#284748] to-[#1a3031]',
	'from-[#4b563c] to-[#323a28]',
	'from-[#3e463b] to-[#282e26]',
	'from-[#4d4136] to-[#332a22]',
]

export const DEFAULT_COVER =
	'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80'

export function formatTime(iso?: string): string {
	if (!iso) return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return iso
	return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function classifyAssetKind(contentType: string, filename: string): FileAsset['kind'] {
	const ct = contentType.toLowerCase()
	const name = filename.toLowerCase().split('?')[0]
	if (ct.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|svg)$/.test(name)) return 'image'
	if (ct.startsWith('video/') || /\.(mp4|mov|webm|m4v|mkv)$/.test(name)) return 'video'
	if (ct.startsWith('audio/') || /\.(mp3|m4a|ogg|wav|opus|aac)$/.test(name)) return 'audio'
	if (/\.pdf$/.test(name)) return 'doc'
	if (name.startsWith('http://') || name.startsWith('https://')) return 'link'
	return 'doc'
}

export function mapApiSpace(sp: ApiSpace, index: number): Space {
	const validKinds = ['direct', 'group', 'community', 'organization'] as const
	const kind = validKinds.includes(sp.kind as (typeof validKinds)[number])
		? (sp.kind as Space['kind'])
		: 'community'
	return {
		id: sp.id,
		realmId: sp.realm_id,
		name: sp.name,
		slug: sp.slug,
		description: sp.description || undefined,
		orbImage: sp.icon_url || undefined,
		orbGradient: ORB_GRADIENTS[index % ORB_GRADIENTS.length],
		kind,
	}
}

export function mapApiRealm(r: ApiRealm, spaces: Space[]): Realm {
	return {
		id: r.id,
		name: r.name,
		slug: r.slug,
		description: r.description || undefined,
		coverUrl: r.banner_url || r.icon_url || DEFAULT_COVER,
		accentColor: '#8b5cf6',
		spaces:
			spaces.length > 0
				? spaces
				: [
						{
							id: `${r.id}-general`,
							realmId: r.id,
							name: 'General',
							slug: 'general',
							orbGradient: ORB_GRADIENTS[0],
							kind: 'community',
						},
					],
	}
}

const MEDIA_URL_HOST_PATTERN =
	/^https?:\/\/(r2\.concord\.dexx\.systems\/files\/|media\d*\.giphy\.com\/|media\.tenor\.com\/|c\.tenor\.com\/)/i
const MEDIA_URL_EXT_PATTERN =
	/\.(jpe?g|png|webp|gif|avif|mp4|mov|webm|m4v|mkv|mp3|m4a|ogg|wav|opus|aac|pdf)(\?.*)?$/i

function cleanAttachmentFilename(filename?: string): string {
	if (!filename) return ''
	const trimmed = filename.trim()
	if (!trimmed || /^https?:\/\//i.test(trimmed)) return ''
	// Strip leading UUID or timestamp upload prefixes like "1712345678-abc123-report.pdf"
	const withoutUuid = trimmed.replace(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[-_]?/i, '')
	return withoutUuid || trimmed
}

function formatAttachmentReplyLabel(attachment: Pick<FileAsset, 'kind' | 'filename' | 'contentType' | 'url'>, caption?: string): string {
	const url = (attachment.url || '').toLowerCase()
	const ct = (attachment.contentType || '').toLowerCase()
	const name = (attachment.filename || '').toLowerCase()

	let baseLabel: string
	if (attachment.kind === 'image') {
		if (
			ct === 'image/gif' ||
			/\.gif(\?|$)/i.test(url) ||
			/giphy\.com|tenor\.com/i.test(url)
		) {
			baseLabel = name.includes('sticker') ? 'Sticker' : 'GIF'
		} else if (name.includes('sticker')) {
			baseLabel = 'Sticker'
		} else {
			baseLabel = 'Photo'
		}
	} else if (attachment.kind === 'video') {
		baseLabel = 'Video'
	} else if (attachment.kind === 'audio') {
		baseLabel = 'Voice note'
	} else if (attachment.kind === 'doc') {
		const cleaned = cleanAttachmentFilename(attachment.filename)
		baseLabel = cleaned ? `Document · ${cleaned}` : 'Document'
	} else {
		baseLabel = 'Attachment'
	}

	const cleanCaption = (caption || '').trim().replace(/\s+/g, ' ')
	if (cleanCaption && !MEDIA_URL_HOST_PATTERN.test(cleanCaption)) {
		const combined = `${baseLabel} · ${cleanCaption}`
		return combined.length > 80 ? `${combined.slice(0, 79)}…` : combined
	}
	return baseLabel.length > 80 ? `${baseLabel.slice(0, 79)}…` : baseLabel
}

/**
 * Formats a short, human-readable reply quote excerpt for any message (ChatMessage or raw ApiMessage).
 * Ensures raw R2 / media URLs never leak into reply quotes.
 */
export function formatReplyExcerpt(
	source:
		| Pick<ChatMessage, 'content' | 'attachment' | 'isEncrypted'>
		| Pick<ApiMessage, 'id' | 'space_id' | 'content' | 'type' | 'is_encrypted'>
): string {
	if ('attachment' in source && source.attachment) {
		return formatAttachmentReplyLabel(source.attachment, source.content)
	}

	const raw = (source.content || '').trim()
	if (!raw) return 'Message'

	if ('isEncrypted' in source && source.isEncrypted) return 'Encrypted message'
	if ('is_encrypted' in source && source.is_encrypted) return 'Encrypted message'

	const lines = raw.split('\n')
	const firstLine = lines[0].trim()
	if (/^https?:\/\/\S+$/i.test(firstLine)) {
		const isMediaLike =
			('type' in source && (source.type === 'media' || source.type === 'file')) ||
			MEDIA_URL_HOST_PATTERN.test(firstLine) ||
			MEDIA_URL_EXT_PATTERN.test(firstLine)
		if (isMediaLike) {
			const pathname = firstLine.split('?')[0]
			const filename = decodeURIComponent(pathname.split('/').pop() || 'attachment')
			const kind = classifyAssetKind('', firstLine)
			const caption = lines.slice(1).join(' ').trim()
			return formatAttachmentReplyLabel(
				{
					kind,
					filename,
					contentType: kind === 'image' ? 'image/*' : kind === 'video' ? 'video/*' : kind === 'audio' ? 'audio/*' : 'application/octet-stream',
					url: firstLine,
				},
				caption
			)
		}
	}

	const collapsed = raw.replace(/\s+/g, ' ')
	return collapsed.length > 80 ? `${collapsed.slice(0, 79)}…` : collapsed
}

export function extractMediaAttachmentFromMessage(
	m: ApiMessage,
	createdAt: string
): { content: string; attachment?: FileAsset } {
	const raw = (m.content || '').trim()
	if (!raw) return { content: '' }

	const lines = raw.split('\n')
	const firstLine = lines[0].trim()
	if (!/^https?:\/\/\S+$/i.test(firstLine)) return { content: m.content }

	const safeUrl = safeMediaUrl(firstLine)
	if (!safeUrl) return { content: m.content }

	const isMediaUrl =
		m.type === 'media' ||
		m.type === 'file' ||
		/^https?:\/\/r2\.concord\.dexx\.systems\/files\//i.test(safeUrl) ||
		/^https?:\/\/media\d*\.giphy\.com\//i.test(safeUrl) ||
		/^https?:\/\/media\.tenor\.com\//i.test(safeUrl) ||
		/\.(jpe?g|png|webp|gif|avif|mp4|mov|webm|m4v|mp3|m4a|ogg|wav|opus|pdf)(\?.*)?$/i.test(safeUrl)

	if (!isMediaUrl) return { content: m.content }

	const pathname = safeUrl.split('?')[0]
	const filename = decodeURIComponent(pathname.split('/').pop() || 'attachment')
	const kind = classifyAssetKind('', safeUrl)
	const caption = lines.slice(1).join('\n').trim()

	return {
		content: caption,
		attachment: {
			id: `att-${m.id}`,
			spaceId: m.space_id,
			filename,
			contentType:
				kind === 'image'
					? 'image/*'
					: kind === 'video'
						? 'video/*'
						: kind === 'audio'
							? 'audio/*'
							: 'application/octet-stream',
			sizeBytes: 0,
			url: safeUrl,
			kind,
			createdAt,
		},
	}
}

export function mapApiMessage(
	m: ApiMessage,
	currentUserId?: string,
	byId?: Map<string, ApiMessage>
): ChatMessage {
	const groupedReactions = new Map<string, { emoji: string; count: number; reacted?: boolean }>()
	if (Array.isArray(m.reactions)) {
		for (const rx of m.reactions) {
			const existing = groupedReactions.get(rx.emoji)
			const count = rx.count ?? (existing ? existing.count + 1 : 1)
			const reacted = existing?.reacted || (currentUserId ? rx.user_id === currentUserId : false)
			groupedReactions.set(rx.emoji, { emoji: rx.emoji, count, reacted })
		}
	}
	const authorName =
		m.author?.display_name || m.author?.username || m.author_name || m.author_handle || 'Member'
	const authorHandle = m.author?.username || m.author_handle || 'member'
	const authorAvatar = safeMediaUrl(m.author?.avatar_url || m.author_avatar) || undefined

	const parent = m.reply_to_id && byId ? byId.get(m.reply_to_id) : undefined
	const replyTo = parent
		? {
				id: parent.id,
				authorName:
					parent.author?.display_name ||
					parent.author?.username ||
					parent.author_name ||
					parent.author_handle ||
					'Member',
				excerpt: formatReplyExcerpt(parent),
			}
		: undefined

	const createdAt = formatTime(m.inserted_at ?? m.created_at)
	const rawEditedAt = (m as ApiMessage & { edited_at?: string | null }).edited_at
	const editedAt = rawEditedAt ? formatTime(rawEditedAt) : undefined
	const parsed = m.is_encrypted
		? { content: m.content }
		: extractMediaAttachmentFromMessage(m, createdAt)
	const mlsKind =
		m.mls_kind === 'application' || m.mls_kind === 'commit' ? m.mls_kind : undefined

	return {
		id: m.id,
		spaceId: m.space_id,
		authorId: m.author_id,
		authorName,
		authorHandle,
		authorAvatar,
		isSelf: Boolean(currentUserId && m.author_id === currentUserId),
		content: parsed.content,
		attachment: parsed.attachment,
		replyTo,
		reactions: groupedReactions.size > 0 ? Array.from(groupedReactions.values()) : undefined,
		...(m.is_encrypted !== undefined ? { isEncrypted: Boolean(m.is_encrypted) } : {}),
		...(typeof m.mls_epoch === 'number' ? { mlsEpoch: m.mls_epoch } : {}),
		...(mlsKind ? { mlsKind } : {}),
		...(editedAt ? { editedAt } : {}),
		createdAt,
	}
}

export function mapApiFile(f: ApiFileAsset): FileAsset {
	const kind = classifyAssetKind(f.content_type, f.url || f.filename)
	return {
		id: f.id,
		spaceId: f.space_id,
		filename: f.filename,
		contentType: f.content_type,
		sizeBytes: f.size_bytes,
		url: safeMediaUrl(f.url) || '',
		kind,
		createdAt: formatTime(f.inserted_at ?? f.created_at),
	}
}

export function isLiveId(id: string): boolean {
	return isUuid(id)
}

export function newTempId(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return `tmp-${crypto.randomUUID()}`
	}
	return `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function shouldIgnorePaneSwipe(target: EventTarget | null, boundary: HTMLElement | null): boolean {
	let node = target as HTMLElement | null
	while (node && node !== boundary) {
		if (node.dataset?.noPaneSwipe === 'true') return true
		const tag = node.tagName
		if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'AUDIO' || tag === 'VIDEO' || tag === 'SELECT') {
			return true
		}
		if (node.scrollWidth > node.clientWidth + 2) {
			const style = window.getComputedStyle(node)
			if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
				return true
			}
		}
		node = node.parentElement
	}
	return false
}
