import { useEffect, useRef, useState } from 'react'
import {
	ApiError,
	addReaction,
	createRealm,
	createSpace,
	fetchFiles,
	fetchMedia,
	fetchMessages,
	fetchRealms,
	fetchSpaces,
	joinSpace,
	removeReaction,
	sendMessage,
	updateSpaceIdentity,
	type ApiFileAsset,
	type ApiMessage,
	type ApiRealm,
	type ApiSpace,
} from '../../lib/api'
import {
	clearSession,
	getSession,
	listenForTauriDeepLink,
	startSignIn,
	type ConcordSession,
} from '../../lib/auth'
import { INITIAL_FILES, INITIAL_MESSAGES, INITIAL_REALMS } from '../../lib/demo'
import { hasNativeGallery } from '../../lib/gallery'
import { hapticMenu, hapticReply, hapticTap } from '../../lib/haptics'
import { ConcordSocket, type SocketConnectionState } from '../../lib/socket'
import { useVoiceRecorder } from '../../lib/useVoiceRecorder'
import { isUuid, safeMediaUrl } from '../../lib/url'
import type { ChatMessage, FileAsset, Realm, RoomViewMode, Space } from '../../lib/types'
import {
	AttachmentTray,
	uploadStagedAttachment,
	type DeviceGalleryItem,
	type StagedAttachment,
} from '../components/AttachmentTray'
import {
	ForwardMessageSheet,
	ImageLightbox,
	MessageContextMenu,
	MessageInfoPopover,
	ScheduleMessageSheet,
	SettingsSheet,
	type ScheduledMessageItem,
} from '../components/ChatOverlays'
import { ChatStream } from '../components/ChatStream'
import { CreateRealmModal, CreateSpaceModal } from '../components/CreateModals'
import { LeftRealmsPanel } from '../components/LeftRealmsPanel'
import { MessageComposer } from '../components/MessageComposer'
import { RightSpacePanel } from '../components/RightSpacePanel'
import { SpaceDetailsDrawer, type SpacePersonaState } from '../components/SpaceDetailsDrawer'
import { SpaceOrbBar } from '../components/SpaceOrbBar'
import { StickerGifTray } from '../components/StickerGifTray'

export const metadata = { title: 'Concord' }

const VIEW_MODE_KEY = 'concord_realms_view_mode_v2'

const ORB_GRADIENTS = [
	'from-[#244438] to-[#172c24]',
	'from-[#524236] to-[#372c24]',
	'from-[#354c3a] to-[#233327]',
	'from-[#284748] to-[#1a3031]',
	'from-[#4b563c] to-[#323a28]',
	'from-[#3e463b] to-[#282e26]',
	'from-[#4d4136] to-[#332a22]',
]

const DEFAULT_COVER =
	'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80'

function formatTime(iso?: string): string {
	if (!iso) return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return iso
	return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function classifyAssetKind(contentType: string, filename: string): FileAsset['kind'] {
	const ct = contentType.toLowerCase()
	const name = filename.toLowerCase()
	if (ct.startsWith('image/')) return 'image'
	if (ct.startsWith('video/')) return 'video'
	if (ct.startsWith('audio/')) return 'audio'
	if (name.startsWith('http://') || name.startsWith('https://')) return 'link'
	return 'doc'
}

function mapApiSpace(sp: ApiSpace, index: number): Space {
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

function mapApiRealm(r: ApiRealm, spaces: Space[]): Realm {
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

function mapApiMessage(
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
				excerpt: parent.content.slice(0, 64),
			}
		: undefined

	return {
		id: m.id,
		spaceId: m.space_id,
		authorId: m.author_id,
		authorName,
		authorHandle,
		authorAvatar,
		isSelf: Boolean(currentUserId && m.author_id === currentUserId),
		content: m.content,
		replyTo,
		reactions: groupedReactions.size > 0 ? Array.from(groupedReactions.values()) : undefined,
		createdAt: formatTime(m.inserted_at ?? m.created_at),
	}
}

function mapApiFile(f: ApiFileAsset): FileAsset {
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

function isLiveId(id: string): boolean {
	return isUuid(id)
}

function newTempId(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return `tmp-${crypto.randomUUID()}`
	}
	return `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function shouldIgnorePaneSwipe(target: EventTarget | null, boundary: HTMLElement | null): boolean {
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

export default function ConcordAppPage() {
	const [session, setSession] = useState<ConcordSession | null>(null)
	const [viewMode, setViewMode] = useState<RoomViewMode>(() => {
		if (typeof window === 'undefined') return 'grid-visual'
		const saved = localStorage.getItem(VIEW_MODE_KEY)
		if (saved === 'grid-titled' || saved === 'grid-visual' || saved === 'list') return saved
		return 'grid-visual'
	})
	const [settingsOpen, setSettingsOpen] = useState(false)
	const [realms, setRealms] = useState<Realm[]>(INITIAL_REALMS)
	const [activeRealmId, setActiveRealmId] = useState(INITIAL_REALMS[0].id)
	const [activeSpaceId, setActiveSpaceId] = useState(INITIAL_REALMS[0].spaces[0].id)

	const [messagesBySpace, setMessagesBySpace] = useState<Record<string, ChatMessage[]>>(INITIAL_MESSAGES)
	const [filesBySpace, setFilesBySpace] = useState<Record<string, FileAsset[]>>(INITIAL_FILES)
	const [personasBySpace, setPersonasBySpace] = useState<Record<string, SpacePersonaState>>({})

	// Device gallery items persisted across tray opens in this session
	const [deviceGallery, setDeviceGallery] = useState<DeviceGalleryItem[]>([])
	const [stagedAttachments, setStagedAttachments] = useState<StagedAttachment[]>([])
	const [isSendingStaged, setIsSendingStaged] = useState(false)
	const webFileInputRef = useRef<HTMLInputElement>(null)
	const [scheduleOpen, setScheduleOpen] = useState(false)
	const [scheduledMessages, setScheduledMessages] = useState<ScheduledMessageItem[]>(() => {
		if (typeof window === 'undefined') return []
		try {
			const raw = window.localStorage.getItem('concord_scheduled_messages_v1')
			const parsed = raw ? JSON.parse(raw) : []
			return Array.isArray(parsed) ? parsed : []
		} catch {
			return []
		}
	})

	const [draft, setDraft] = useState('')
	const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
	const [replyPulse, setReplyPulse] = useState(false)
	const [orbBarExpanded, setOrbBarExpanded] = useState(false)
	const [openTray, setOpenTray] = useState<'none' | 'media' | 'stickers'>('none')
	const [spaceDrawerOpen, setSpaceDrawerOpen] = useState(false)

	// Action modals
	const [createRealmOpen, setCreateRealmOpen] = useState(false)
	const [createSpaceOpen, setCreateSpaceOpen] = useState(false)

	// Long-press context menu (anchored popover), message info (Check), selection mode
	const [contextMenu, setContextMenu] = useState<{ msg: ChatMessage; x: number; y: number } | null>(null)
	const [infoMsg, setInfoMsg] = useState<ChatMessage | null>(null)
	const [lightboxImage, setLightboxImage] = useState<{ url: string; filename: string } | null>(null)
	const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null)

	const scrollToMessage = (targetId: string) => {
		const el = document.getElementById(`msg-${targetId}`)
		if (!el) return
		hapticTap()
		el.scrollIntoView({ behavior: 'smooth', block: 'center' })
		setHighlightedMsgId(targetId)
		window.setTimeout(() => {
			setHighlightedMsgId((cur) => (cur === targetId ? null : cur))
		}, 1400)
	}
	const [forwardMsg, setForwardMsg] = useState<ChatMessage | null>(null)
	const [selectionMode, setSelectionMode] = useState(false)
	const [selectedMsgIds, setSelectedMsgIds] = useState<Set<string>>(() => new Set())
	const [keptMsgIds, setKeptMsgIds] = useState<Set<string>>(() => new Set())
	const [toastMsg, setToastMsg] = useState<string | null>(null)

	const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	const longPressOriginRef = useRef<{ x: number; y: number } | null>(null)
	const longPressTriggeredRef = useRef(false)
	const lastTapRef = useRef<{ msgId: string; time: number } | null>(null)
	const replyPulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	const composerInputRef = useRef<HTMLInputElement>(null)

	// Realtime socket state
	const socketRef = useRef<ConcordSocket | null>(null)
	const [socketState, setSocketState] = useState<SocketConnectionState>('disconnected')

	// Mobile 3-panel spatial state
	const [mobilePane, setMobilePane] = useState<'left' | 'center' | 'right'>('center')
	const touchStartRef = useRef<{ x: number; y: number } | null>(null)
	const messagesEndRef = useRef<HTMLDivElement>(null)

	const activeRealm = realms.find((r) => r.id === activeRealmId) || realms[0]
	const activeSpace = activeRealm.spaces.find((s) => s.id === activeSpaceId) || activeRealm.spaces[0]
	const messages = messagesBySpace[activeSpace.id] || []
	const spaceFiles = filesBySpace[activeSpace.id] || []
	const activePersona: SpacePersonaState = personasBySpace[activeSpace.id] || {
		title: session?.user.display_name || 'You',
		mood: '',
		tag: session?.user.username || '',
		is_anonymous: false,
	}

	const showToast = (msg: string) => {
		setToastMsg(msg)
		if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
		toastTimerRef.current = setTimeout(() => setToastMsg(null), 1800)
	}

	useEffect(() => {
		setSession(getSession())

		let cancelled = false
		let unlisten: (() => void) | undefined
		listenForTauriDeepLink((s) => setSession(s)).then((fn) => {
			if (cancelled) fn()
			else unlisten = fn
		})
		return () => {
			cancelled = true
			unlisten?.()
		}
	}, [])

	// Hydrate Realms & Spaces when signed in
	useEffect(() => {
		if (!session?.access_token) return
		let cancelled = false

		;(async () => {
			try {
				const apiRealms = await fetchRealms()
				if (cancelled || !apiRealms.length) return

				const hydrated: Realm[] = await Promise.all(
					apiRealms.map(async (r) => {
						try {
							const spList = await fetchSpaces(r.id)
							return mapApiRealm(
								r,
								spList.map((sp, i) => mapApiSpace(sp, i))
							)
						} catch {
							return mapApiRealm(r, [])
						}
					})
				)

				if (!cancelled && hydrated.length > 0) {
					setRealms(hydrated)
					setActiveRealmId(hydrated[0].id)
					setActiveSpaceId(hydrated[0].spaces[0].id)
				}
			} catch {
				// Graceful fallback
			}
		})()

		return () => {
			cancelled = true
		}
	}, [session?.access_token])

	// Hydrate active Space messages and files when live
	useEffect(() => {
		if (!session?.access_token || !isLiveId(activeSpace.id)) return
		let cancelled = false

		;(async () => {
			try {
				const [apiMsgs, apiFiles, apiMedia] = await Promise.all([
					fetchMessages(activeSpace.id).catch(() => []),
					fetchFiles(activeSpace.id).catch(() => []),
					fetchMedia(activeSpace.id).catch(() => []),
				])
				if (cancelled) return

				if (apiMsgs.length > 0) {
					const byId = new Map(apiMsgs.map((m) => [m.id, m]))
					setMessagesBySpace((prev) => ({
						...prev,
						[activeSpace.id]: apiMsgs.map((m) => mapApiMessage(m, session.user.id, byId)),
					}))
				}
				const combinedFiles = [...apiFiles, ...apiMedia]
				if (combinedFiles.length > 0) {
					const dedup = new Map<string, FileAsset>()
					for (const f of combinedFiles) {
						dedup.set(f.id, mapApiFile(f))
					}
					setFilesBySpace((prev) => ({
						...prev,
						[activeSpace.id]: Array.from(dedup.values()),
					}))
				}
			} catch {
				// Graceful fallback
			}
		})()

		return () => {
			cancelled = true
		}
	}, [session?.access_token, session?.user.id, activeSpace.id])

	// ConcordSocket lifecycle
	useEffect(() => {
		if (!session?.access_token) {
			socketRef.current?.disconnect()
			socketRef.current = null
			setSocketState('disconnected')
			return
		}

		const socket = new ConcordSocket()
		socketRef.current = socket
		const unsubState = socket.onStateChange((st) => setSocketState(st))
		socket.connect()

		return () => {
			unsubState()
			socket.disconnect()
			socketRef.current = null
		}
	}, [session?.access_token])

	// Join active Space channel
	useEffect(() => {
		const socket = socketRef.current
		if (!socket || !session?.access_token || !isLiveId(activeSpace.id)) return

		const leave = socket.join(`space:${activeSpace.id}`, (event, payload) => {
			if (event === 'message_created' && payload?.id) {
				const mapped = mapApiMessage(payload as ApiMessage, session.user.id)
				setMessagesBySpace((prev) => {
					const existing = prev[activeSpace.id] || []
					if (existing.some((m) => m.id === mapped.id)) return prev
					return { ...prev, [activeSpace.id]: [...existing, mapped] }
				})
			} else if (event === 'reaction_added' && payload?.message_id && payload?.emoji) {
				if (payload.user_id && payload.user_id === session.user.id) return
				setMessagesBySpace((prev) => ({
					...prev,
					[activeSpace.id]: (prev[activeSpace.id] || []).map((m) => {
						if (m.id !== payload.message_id) return m
						const list = m.reactions ? [...m.reactions] : []
						const idx = list.findIndex((r) => r.emoji === payload.emoji)
						if (idx >= 0) {
							list[idx] = { ...list[idx], count: list[idx].count + 1 }
						} else {
							list.push({ emoji: payload.emoji, count: 1, reacted: false })
						}
						return { ...m, reactions: list }
					}),
				}))
			}
		})

		return () => {
			leave()
		}
	}, [session?.access_token, session?.user.id, activeSpace.id])

	useEffect(() => {
		messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
	}, [messages.length, activeSpace.id])

	useEffect(() => {
		setContextMenu(null)
		setInfoMsg(null)
		setSelectionMode(false)
		setSelectedMsgIds(new Set())
		setReplyTo(null)
		setOpenTray('none')
	}, [activeSpace.id])

	useEffect(() => {
		return () => {
			if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current)
			if (replyPulseTimerRef.current) clearTimeout(replyPulseTimerRef.current)
			if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
		}
	}, [])

	const openContextMenuAt = (msg: ChatMessage, clientX: number, clientY: number) => {
		const menuW = 228
		const menuH = 340
		const vw = typeof window !== 'undefined' ? window.innerWidth : 390
		const vh = typeof window !== 'undefined' ? window.innerHeight : 844
		const x = Math.max(12, Math.min(clientX - menuW / 2, vw - menuW - 12))
		const y = Math.max(16, Math.min(clientY - 40, vh - menuH - 16))
		setContextMenu({ msg, x, y })
	}

	const triggerReply = (msg: ChatMessage) => {
		hapticReply()
		setReplyTo(msg)
		setContextMenu(null)
		setOpenTray('none')
		setOrbBarExpanded(false)
		setReplyPulse(true)
		if (replyPulseTimerRef.current) clearTimeout(replyPulseTimerRef.current)
		replyPulseTimerRef.current = setTimeout(() => setReplyPulse(false), 700)
		composerInputRef.current?.focus()
	}

	const handleChangeViewMode = (mode: RoomViewMode) => {
		setViewMode(mode)
		localStorage.setItem(VIEW_MODE_KEY, mode)
	}

	const handleSelectRealm = (realmId: string) => {
		const target = realms.find((r) => r.id === realmId)
		if (!target) return
		setActiveRealmId(target.id)
		setActiveSpaceId(target.spaces[0].id)
		setMobilePane('center')
	}

	const sendTextContent = async (rawText: string, targetSpaceId = activeSpace.id) => {
		const text = rawText.trim()
		if (!text) return

		hapticTap()
		const tempId = newTempId()
		const currentReply = targetSpaceId === activeSpace.id ? replyTo : null
		const newMsg: ChatMessage = {
			id: tempId,
			spaceId: targetSpaceId,
			authorId: session?.user.id || 'self',
			authorName: activePersona.is_anonymous
				? 'Anonymous'
				: activePersona.title || session?.user.display_name || 'You',
			authorHandle: activePersona.tag || session?.user.username || 'galediç',
			authorAvatar: session?.user.avatar_url,
			isSelf: true,
			content: text,
			replyTo: currentReply
				? {
						id: currentReply.id,
						authorName: currentReply.authorName,
						excerpt: currentReply.content.slice(0, 64),
					}
				: undefined,
			createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
		}

		setMessagesBySpace((prev) => ({
			...prev,
			[targetSpaceId]: [...(prev[targetSpaceId] || []), newMsg],
		}))
		if (targetSpaceId === activeSpace.id) {
			setDraft('')
			setReplyTo(null)
		}

		if (session?.access_token && isLiveId(targetSpaceId)) {
			try {
				const created = await sendMessage(targetSpaceId, {
					content: text,
					reply_to_id: currentReply && isLiveId(currentReply.id) ? currentReply.id : undefined,
				})
				setMessagesBySpace((prev) => {
					const list = prev[targetSpaceId] || []
					const alreadyArrivedViaWs = list.some((m) => m.id === created.id)
					const next = alreadyArrivedViaWs
						? list.filter((m) => m.id !== tempId)
						: list.map((m) => (m.id === tempId ? { ...m, id: created.id } : m))
					return { ...prev, [targetSpaceId]: next }
				})
			} catch {
				// Keep optimistic message
			}
		}
	}

	const handleSendMessage = async (e?: React.FormEvent) => {
		e?.preventDefault()
		if (stagedAttachments.length > 0) {
			if (isSendingStaged) return
			setIsSendingStaged(true)
			const items = [...stagedAttachments]
			const singleCaption = items.length === 1 ? draft.trim() || undefined : undefined
			setStagedAttachments([])
			setDraft('')
			setOpenTray('none')
			try {
				for (const item of items) {
					const asset = await uploadStagedAttachment(item, activeSpace.id)
					await handleSendAsset(asset, singleCaption)
				}
			} catch (err) {
				showToast(err instanceof Error ? err.message : 'Upload failed')
			} finally {
				setIsSendingStaged(false)
			}
			return
		}
		await sendTextContent(draft)
	}

	const handleSendAsset = async (asset: FileAsset, caption?: string) => {
		const targetSpaceId = activeSpace.id
		setFilesBySpace((prev) => ({
			...prev,
			[targetSpaceId]: [asset, ...(prev[targetSpaceId] || [])],
		}))

		const content = caption || ''

		const tempId = newTempId()
		const newMsg: ChatMessage = {
			id: tempId,
			spaceId: targetSpaceId,
			authorId: session?.user.id || 'self',
			authorName: activePersona.title || session?.user.display_name || 'You',
			authorHandle: activePersona.tag || session?.user.username || 'galediç',
			isSelf: true,
			content,
			attachment: asset,
			createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
		}

		setMessagesBySpace((prev) => ({
			...prev,
			[targetSpaceId]: [...(prev[targetSpaceId] || []), newMsg],
		}))

		if (session?.access_token && isLiveId(targetSpaceId)) {
			const backendType =
				asset.kind === 'image' || asset.kind === 'video' || asset.kind === 'audio'
					? 'media'
					: 'file'
			try {
				const created = await sendMessage(targetSpaceId, {
					content: content || asset.url,
					type: backendType,
				})
				setMessagesBySpace((prev) => {
					const list = prev[targetSpaceId] || []
					const alreadyArrivedViaWs = list.some((m) => m.id === created.id)
					const next = alreadyArrivedViaWs
						? list.filter((m) => m.id !== tempId)
						: list.map((m) => (m.id === tempId ? { ...m, id: created.id } : m))
					return { ...prev, [targetSpaceId]: next }
				})
			} catch {
				// Optimistic local state already updated
			}
		}
	}

	const handleToggleReaction = async (msgId: string, emoji: string) => {
		hapticTap()
		const targetMsg = (messagesBySpace[activeSpace.id] || []).find((m) => m.id === msgId)
		const wasReacted = Boolean(targetMsg?.reactions?.find((r) => r.emoji === emoji)?.reacted)

		setMessagesBySpace((prev) => ({
			...prev,
			[activeSpace.id]: (prev[activeSpace.id] || []).map((m) => {
				if (m.id !== msgId) return m
				const list = m.reactions ? [...m.reactions] : []
				const idx = list.findIndex((r) => r.emoji === emoji)
				if (idx >= 0) {
					const existing = list[idx]
					if (existing.reacted) {
						if (existing.count <= 1) list.splice(idx, 1)
						else list[idx] = { ...existing, count: existing.count - 1, reacted: false }
					} else {
						list[idx] = { ...existing, count: existing.count + 1, reacted: true }
					}
				} else {
					list.push({ emoji, count: 1, reacted: true })
				}
				return { ...m, reactions: list }
			}),
		}))
		setContextMenu(null)

		if (session?.access_token && isLiveId(msgId)) {
			try {
				if (wasReacted) await removeReaction(msgId, emoji)
				else await addReaction(msgId, emoji)
			} catch {
				// Optimistic reaction kept
			}
		}
	}

	const handleCopyMessage = async (msg: ChatMessage) => {
		const copyValue = msg.content || msg.attachment?.url
		if (!copyValue) return
		hapticTap()
		try {
			await navigator.clipboard.writeText(copyValue)
			showToast(msg.content ? 'Copied text' : 'Copied link')
		} catch {
			showToast('Could not copy')
		}
		setContextMenu(null)
	}

	const handleDeleteMessages = (ids: string[]) => {
		hapticTap()
		const idSet = new Set(ids)
		setMessagesBySpace((prev) => ({
			...prev,
			[activeSpace.id]: (prev[activeSpace.id] || []).filter((m) => !idSet.has(m.id)),
		}))
		setContextMenu(null)
		setInfoMsg(null)
		setSelectionMode(false)
		setSelectedMsgIds(new Set())
		showToast(ids.length > 1 ? `Deleted ${ids.length} messages` : 'Message deleted')
	}

	const toggleSelectMsg = (id: string) => {
		hapticTap()
		setSelectedMsgIds((prev) => {
			const next = new Set(prev)
			if (next.has(id)) next.delete(id)
			else next.add(id)
			if (next.size === 0) setSelectionMode(false)
			return next
		})
	}

	const toggleKeptMsg = (id: string) => {
		hapticTap()
		setKeptMsgIds((prev) => {
			const next = new Set(prev)
			if (next.has(id)) {
				next.delete(id)
				showToast('Removed from Kept')
			} else {
				next.add(id)
				showToast('Message kept')
			}
			return next
		})
		setContextMenu(null)
	}

	useEffect(() => {
		if (typeof window === 'undefined') return
		try {
			window.localStorage.setItem('concord_scheduled_messages_v1', JSON.stringify(scheduledMessages))
		} catch {
			// ignore storage error
		}
	}, [scheduledMessages])

	useEffect(() => {
		if (scheduledMessages.length === 0) return
		const checkDue = () => {
			const now = Date.now()
			const due = scheduledMessages.filter((item) => item.sendAt <= now)
			if (due.length === 0) return
			setScheduledMessages((prev) => prev.filter((item) => item.sendAt > now))
			for (const item of due) {
				void sendTextContent(item.content, item.spaceId)
			}
			showToast(due.length === 1 ? 'Scheduled message sent' : `${due.length} scheduled messages sent`)
		}
		checkDue()
		const timer = setInterval(checkDue, 5000)
		return () => clearInterval(timer)
	}, [scheduledMessages])

	const handleWebFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const files = Array.from(e.target.files || [])
		e.target.value = ''
		if (files.length === 0) return
		const nextStaged: StagedAttachment[] = await Promise.all(
			files.map(async (file, idx) => {
				const isImage = file.type.startsWith('image/')
				const isVideo = file.type.startsWith('video/')
				const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
				let textPreview: string | undefined
				if (!isImage && !isVideo && !isPdf && (file.type.startsWith('text/') || /\.(md|txt|json|csv)$/i.test(file.name))) {
					textPreview = (await file.text()).slice(0, 4000)
				}
				return {
					id: `web-${Date.now()}-${idx}`,
					file,
					previewUrl: URL.createObjectURL(file),
					kind: isImage ? 'image' : isVideo ? 'video' : 'doc',
					rotation: 0,
					cropMode: 'original' as const,
					isPdf,
					textPreview,
				}
			})
		)
		setStagedAttachments((prev) => [...prev, ...nextStaged])
	}

	const handleComposerPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
		const dt = e.clipboardData
		if (!dt) return

		// 1. Pasted image/GIF binary from clipboard (Gboard GIFs, screenshots, copied images)
		const pastedFiles: File[] = []
		for (const item of Array.from(dt.items || [])) {
			if (item.kind === 'file' && item.type.startsWith('image/')) {
				const f = item.getAsFile()
				if (f) pastedFiles.push(f)
			}
		}
		if (pastedFiles.length > 0) {
			e.preventDefault()
			const staged: StagedAttachment[] = pastedFiles.map((file, idx) => ({
				id: `paste-${Date.now()}-${idx}`,
				file,
				previewUrl: URL.createObjectURL(file),
				kind: 'image',
				rotation: 0,
				cropMode: 'original',
			}))
			setStagedAttachments((prev) => [...prev, ...staged])
			showToast(pastedFiles.length === 1 ? 'Image ready to send' : `${pastedFiles.length} images ready`)
			return
		}

		// 2. Pasted direct GIF link (e.g. from X, WhatsApp, Tenor, Giphy)
		const text = dt.getData('text/plain')?.trim() || ''
		const isDirectGifUrl =
			/^https?:\/\/\S+\.(gif|webp)(\?\S*)?$/i.test(text) ||
			/^https?:\/\/(media\d?\.giphy\.com|media\.tenor\.com|c\.tenor\.com)\/\S+$/i.test(text)
		if (isDirectGifUrl) {
			e.preventDefault()
			void handleSendAsset({
				id: `gif-${Date.now()}`,
				spaceId: activeSpace.id,
				filename: 'sticker.gif',
				contentType: 'image/gif',
				sizeBytes: 0,
				url: text,
				kind: 'image',
				createdAt: 'Just now',
			})
			showToast('GIF sent')
		}
	}

	const voice = useVoiceRecorder({
		activeSpaceId: activeSpace.id,
		hasSession: Boolean(session?.access_token),
		onBeforeStart: () => {
			setOpenTray('none')
			setOrbBarExpanded(false)
		},
		onSendAsset: handleSendAsset,
		onError: showToast,
	})

	useEffect(() => {
		voice.cancel()
	}, [activeSpace.id, voice.cancel])

	// Touch handlers: long-press vibration + context menu, double-tap instant reply
	const onMessageTouchStart = (msg: ChatMessage, e: React.TouchEvent) => {
		if (selectionMode) return
		const t = e.touches[0]
		const tx = t.clientX
		const ty = t.clientY
		longPressOriginRef.current = { x: tx, y: ty }
		longPressTriggeredRef.current = false
		if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current)
		longPressTimerRef.current = setTimeout(() => {
			longPressTriggeredRef.current = true
			hapticMenu()
			openContextMenuAt(msg, tx, ty)
		}, 420)
	}

	const onMessageTouchMove = (e: React.TouchEvent) => {
		if (!longPressOriginRef.current || !longPressTimerRef.current) return
		const t = e.touches[0]
		if (
			Math.abs(t.clientX - longPressOriginRef.current.x) > 10 ||
			Math.abs(t.clientY - longPressOriginRef.current.y) > 10
		) {
			clearTimeout(longPressTimerRef.current)
			longPressTimerRef.current = null
		}
	}

	const onMessageTouchEnd = (msg: ChatMessage, e: React.TouchEvent) => {
		if (longPressTimerRef.current) {
			clearTimeout(longPressTimerRef.current)
			longPressTimerRef.current = null
		}
		if (selectionMode) {
			toggleSelectMsg(msg.id)
			return
		}
		const origin = longPressOriginRef.current
		longPressOriginRef.current = null
		if (longPressTriggeredRef.current || !origin) return

		const t = e.changedTouches[0]
		const moved = Math.abs(t.clientX - origin.x) > 12 || Math.abs(t.clientY - origin.y) > 12
		if (moved) return

		const now = Date.now()
		const prev = lastTapRef.current
		if (prev && prev.msgId === msg.id && now - prev.time < 320) {
			lastTapRef.current = null
			e.preventDefault()
			triggerReply(msg)
		} else {
			lastTapRef.current = { msgId: msg.id, time: now }
		}
	}

	const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
		if (shouldIgnorePaneSwipe(e.target, e.currentTarget)) {
			touchStartRef.current = null
			return
		}
		const t = e.touches[0]
		touchStartRef.current = { x: t.clientX, y: t.clientY }
	}

	const onTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
		if (!touchStartRef.current) return
		const t = e.changedTouches[0]
		const dx = t.clientX - touchStartRef.current.x
		const dy = t.clientY - touchStartRef.current.y
		touchStartRef.current = null

		if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.5) return

		if (dx > 0) {
			if (mobilePane === 'right') setMobilePane('center')
			else if (mobilePane === 'center') setMobilePane('left')
		} else {
			if (mobilePane === 'left') setMobilePane('center')
			else if (mobilePane === 'center') setMobilePane('right')
		}
	}

	return (
		<div
			id="concord-app-root"
			onTouchStart={onTouchStart}
			onTouchEnd={onTouchEnd}
			onContextMenu={(e) => {
				const tag = (e.target as HTMLElement)?.tagName
				if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
					e.preventDefault()
				}
			}}
			className="h-[100dvh] w-full overflow-hidden bg-[#050a08] text-[#e5ebcd] flex relative select-none"
		>
			{/* LEFT PANEL: Visual Realms Grid */}
			<div
				className={`fixed inset-y-0 left-0 z-30 w-[84vw] max-w-[320px] lg:static lg:w-[292px] lg:translate-x-0 transition-transform duration-300 ease-out ${
					mobilePane === 'left' ? 'translate-x-0 shadow-2xl shadow-black' : '-translate-x-full'
				}`}
			>
				<LeftRealmsPanel
					realms={realms}
					activeRealmId={activeRealm.id}
					viewMode={viewMode}
					onChangeViewMode={handleChangeViewMode}
					onSelectRealm={handleSelectRealm}
					onCreateRealm={() => setCreateRealmOpen(true)}
					onOpenSettings={() => setSettingsOpen(true)}
					session={session}
					onSignIn={() => startSignIn()}
					onSignOut={() => {
						clearSession()
						setSession(null)
						setRealms(INITIAL_REALMS)
						setActiveRealmId(INITIAL_REALMS[0].id)
						setActiveSpaceId(INITIAL_REALMS[0].spaces[0].id)
						setMessagesBySpace(INITIAL_MESSAGES)
						setFilesBySpace(INITIAL_FILES)
						setPersonasBySpace({})
					}}
				/>
			</div>

			{mobilePane === 'left' && (
				<button
					type="button"
					aria-label="Close realms drawer"
					onClick={() => setMobilePane('center')}
					className="fixed inset-0 z-20 bg-black/60 lg:hidden"
				/>
			)}

			{/* CENTER STAGE: Active Space Conversation */}
			<main className="flex-1 min-w-0 h-full flex flex-col bg-[#050a08] relative">
				{/* Transparent Floating Top Bar: ONLY the Centered Floating Space Orb + Pill Name */}
				{selectionMode ? (
					<header className="px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 flex items-center justify-between gap-3 shrink-0 bg-[#241f1b] z-20">
						<button
							type="button"
							onClick={() => {
								setSelectionMode(false)
								setSelectedMsgIds(new Set())
							}}
							className="text-[14px] font-semibold text-[#9e998c] hover:text-[#edf3d2] cursor-pointer"
						>
							Cancel
						</button>
						<span className="text-[15px] font-bold text-[#edf3d2]">
							{selectedMsgIds.size} selected
						</span>
						<button
							type="button"
							onClick={() => handleDeleteMessages(Array.from(selectedMsgIds))}
							className="text-[14px] font-semibold text-red-400 hover:text-red-300 cursor-pointer"
						>
							Delete
						</button>
					</header>
				) : (
					<header className="pointer-events-none absolute top-0 inset-x-0 z-20 pt-[max(0.7rem,env(safe-area-inset-top))] pb-2 flex justify-center bg-transparent">
						<button
							type="button"
							onClick={() => {
								hapticTap()
								setSpaceDrawerOpen(true)
							}}
							className="pointer-events-auto flex flex-col items-center gap-1 group cursor-pointer focus:outline-none"
							title="Space details & persona"
						>
							<div className="relative">
								<div
									className={`w-11 h-11 rounded-full bg-gradient-to-br ${activeSpace.orbGradient} flex items-center justify-center text-[15px] font-bold text-[#edf3d2] shadow-lg shadow-black/45 group-hover:scale-105 transition`}
								>
									{activeSpace.name[0]}
								</div>
								{socketState === 'connected' && (
									<span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#cedb9c] ring-2 ring-[#050a08]" />
								)}
							</div>
							<div className="inline-flex items-center gap-1 px-3.5 py-0.5 rounded-full bg-[#2a241f]/90 backdrop-blur-md shadow-md shadow-black/35 group-hover:bg-[#352e27] transition max-w-[200px]">
								<span className="text-[13px] font-semibold text-[#edf3d2] truncate">
									{activeSpace.name}
								</span>
							</div>
						</button>
					</header>
				)}

				{/* Toast Feedback */}
				{toastMsg && (
					<div className="pointer-events-none absolute top-24 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#cedb9c] text-[#1d1916] text-[13px] font-bold shadow-xl">
						{toastMsg}
					</div>
				)}

				{/* Conversation Stream */}
				<ChatStream
					spaceName={activeSpace.name}
					messages={messages}
					selectionMode={selectionMode}
					selectedMsgIds={selectedMsgIds}
					keptMsgIds={keptMsgIds}
					highlightedMsgId={highlightedMsgId}
					openTray={openTray}
					orbBarExpanded={orbBarExpanded}
					messagesEndRef={messagesEndRef}
					onTriggerReply={triggerReply}
					onOpenContextMenu={openContextMenuAt}
					onToggleSelect={toggleSelectMsg}
					onTouchStart={onMessageTouchStart}
					onTouchMove={onMessageTouchMove}
					onTouchEnd={onMessageTouchEnd}
					onTouchCancel={() => {
						if (longPressTimerRef.current) {
							clearTimeout(longPressTimerRef.current)
							longPressTimerRef.current = null
						}
					}}
					onOpenLightbox={(url, filename) => setLightboxImage({ url, filename })}
					onScrollToMessage={scrollToMessage}
				/>

				{/* Floating Transparent Bottom Dock (Space Orb Arc + Reply + Composer) */}
				<div
					className={
						openTray === 'none'
							? 'pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col bg-transparent'
							: 'relative z-20 flex flex-col bg-transparent shrink-0'
					}
				>
					<SpaceOrbBar
						spaces={activeRealm.spaces}
						activeSpaceId={activeSpace.id}
						expanded={orbBarExpanded}
						onToggleExpanded={() => setOrbBarExpanded((v) => !v)}
						onSelectSpace={(id) => setActiveSpaceId(id)}
					/>

					{/* Hidden System File Picker for Web App (no gallery permission drawer on web) */}
					<input
						ref={webFileInputRef}
						type="file"
						accept="image/*,video/*,.pdf,.md,.txt,.json,.csv,.doc,.docx"
						multiple
						onChange={(e) => void handleWebFilePick(e)}
						className="hidden"
					/>

					{/* Compact Lightweight Web Media Preview/Editor Strip when files are picked via system drawer */}
					{!hasNativeGallery() && stagedAttachments.length > 0 && openTray === 'none' && (
						<div className="pointer-events-auto mx-2.5 mb-1.5 rounded-2xl bg-[#08100d]/95 backdrop-blur-md p-3 shadow-xl space-y-2">
							<div className="flex items-center justify-between gap-2">
								<button
									type="button"
									onClick={() => setStagedAttachments([])}
									className="text-[12px] font-semibold text-[#9e998c] hover:text-[#edf3d2] cursor-pointer"
								>
									Clear ({stagedAttachments.length})
								</button>
								{stagedAttachments[stagedAttachments.length - 1]?.kind === 'image' && (
									<div className="flex items-center gap-1.5">
										<button
											type="button"
											onClick={() => {
												const lastId = stagedAttachments[stagedAttachments.length - 1].id
												setStagedAttachments((prev) =>
													prev.map((s) => (s.id === lastId ? { ...s, rotation: (s.rotation + 90) % 360 } : s))
												)
											}}
											className="px-2.5 py-1 rounded-xl bg-[#0f1f19] hover:bg-[#152a22] text-[12px] font-semibold text-[#edf3d2] cursor-pointer"
										>
											Rotate
										</button>
										<button
											type="button"
											onClick={() => {
												const lastId = stagedAttachments[stagedAttachments.length - 1].id
												setStagedAttachments((prev) =>
													prev.map((s) =>
														s.id === lastId
															? { ...s, cropMode: s.cropMode === 'square' ? 'original' : 'square' }
															: s
													)
												)
											}}
											className={`px-2.5 py-1 rounded-xl text-[12px] font-semibold cursor-pointer ${
												stagedAttachments[stagedAttachments.length - 1].cropMode === 'square'
													? 'bg-[#cedb9c] text-[#050a08]'
													: 'bg-[#0f1f19] text-[#edf3d2]'
											}`}
										>
											1:1
										</button>
									</div>
								)}
							</div>
							<div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
								{stagedAttachments.map((item) => (
									<div key={item.id} className="relative w-16 h-16 rounded-xl overflow-hidden bg-[#050a08] shrink-0">
										{item.kind === 'image' ? (
											<img
												src={item.previewUrl}
												alt={item.file.name}
												style={{ transform: `rotate(${item.rotation}deg)` }}
												className="w-full h-full object-cover"
											/>
										) : item.kind === 'video' ? (
											<video src={item.previewUrl} muted playsInline className="w-full h-full object-cover" />
										) : (
											<div className="w-full h-full flex items-center justify-center px-1 text-[10px] font-semibold text-[#cedb9c] text-center">
												{item.file.name.slice(0, 14)}
											</div>
										)}
									</div>
								))}
							</div>
						</div>
					)}

					<MessageComposer
						spaceName={activeSpace.name}
						draft={draft}
						onDraftChange={setDraft}
						replyTo={replyTo}
						replyPulse={replyPulse}
						onCancelReply={() => setReplyTo(null)}
						openTray={openTray}
						onToggleMedia={() => {
							if (hasNativeGallery()) {
								setOpenTray((t) => (t === 'media' ? 'none' : 'media'))
							} else {
								webFileInputRef.current?.click()
							}
						}}
						onToggleStickers={() => setOpenTray((t) => (t === 'stickers' ? 'none' : 'stickers'))}
						stagedCount={stagedAttachments.length}
						isSendingStaged={isSendingStaged}
						scheduledMessages={scheduledMessages.filter((s) => s.spaceId === activeSpace.id)}
						onOpenSchedule={() => setScheduleOpen(true)}
						onCancelScheduled={(id) => {
							setScheduledMessages((prev) => prev.filter((s) => s.id !== id))
							showToast('Scheduled message canceled')
						}}
						onSendScheduledNow={(item) => {
							setScheduledMessages((prev) => prev.filter((s) => s.id !== item.id))
							void sendTextContent(item.content, item.spaceId)
						}}
						voiceOpen={voice.open}
						voiceUploading={voice.isUploading}
						voiceSeconds={voice.seconds}
						voiceLevelBars={voice.levelBars}
						onStartVoice={() => void voice.start()}
						onCancelVoice={voice.cancel}
						onStopAndSendVoice={voice.stopAndSend}
						onSubmit={handleSendMessage}
						onInputFocus={() => {
							setOrbBarExpanded(false)
							if (stagedAttachments.length === 0) setOpenTray('none')
						}}
						onPaste={handleComposerPaste}
						inputRef={composerInputRef}
					/>
				</div>

				{/* Signal-Style Expandable Device Gallery Drawer */}
				{openTray === 'media' && (
					<AttachmentTray
						spaceId={activeSpace.id}
						galleryItems={deviceGallery}
						stagedAttachments={stagedAttachments}
						onChangeStaged={setStagedAttachments}
						onAddGalleryItems={(items) => setDeviceGallery((prev) => [...items, ...prev])}
						onClose={() => {
							setStagedAttachments([])
							setOpenTray('none')
						}}
					/>
				)}

				{/* Direct Stickers & GIFs Tray */}
				{openTray === 'stickers' && (
					<StickerGifTray
						spaceId={activeSpace.id}
						onClose={() => setOpenTray('none')}
						onSendGif={(asset) => {
							void handleSendAsset(asset)
						}}
					/>
				)}
			</main>

			{/* RIGHT PANEL: Space Shared Media, Docs & Links */}
			<div
				className={`fixed inset-y-0 right-0 z-30 w-[88vw] max-w-[350px] lg:static lg:w-[320px] lg:translate-x-0 transition-transform duration-300 ease-out ${
					mobilePane === 'right' ? 'translate-x-0 shadow-2xl shadow-black' : 'translate-x-full'
				}`}
			>
				<RightSpacePanel
					space={activeSpace}
					files={spaceFiles}
				/>
			</div>

			{contextMenu && (
				<MessageContextMenu
					msg={contextMenu.msg}
					x={contextMenu.x}
					y={contextMenu.y}
					isKept={keptMsgIds.has(contextMenu.msg.id)}
					onClose={() => setContextMenu(null)}
					onReply={triggerReply}
					onCopy={(msg) => void handleCopyMessage(msg)}
					onSelect={(msgId) => {
						setSelectionMode(true)
						setSelectedMsgIds(new Set([msgId]))
						setContextMenu(null)
					}}
					onForward={(msg) => {
						setForwardMsg(msg)
						setContextMenu(null)
					}}
					onToggleKeep={toggleKeptMsg}
					onCheckInfo={(msg) => {
						setInfoMsg(msg)
						setContextMenu(null)
					}}
					onDelete={(msgId) => handleDeleteMessages([msgId])}
				/>
			)}

			{infoMsg && <MessageInfoPopover msg={infoMsg} onClose={() => setInfoMsg(null)} />}

			{forwardMsg && (
				<ForwardMessageSheet
					spaces={activeRealm.spaces}
					onForwardToSpace={(sp) => {
						void sendTextContent(forwardMsg.content || forwardMsg.attachment?.filename || '', sp.id)
						setForwardMsg(null)
						showToast(`Forwarded to ${sp.name}`)
					}}
					onClose={() => setForwardMsg(null)}
				/>
			)}

			{/* SPACE DETAILS + PERSONA DRAWER (Opened by tapping top centered Space Orb + Pill) */}
			{spaceDrawerOpen && (
				<SpaceDetailsDrawer
					realm={activeRealm}
					space={activeSpace}
					role="curator"
					persona={activePersona}
					defaultTitle={session?.user.display_name || 'Concord Member'}
					onSelectSpace={(id) => setActiveSpaceId(id)}
					onCreateSpace={() => setCreateSpaceOpen(true)}
					onUpdateSpace={({ name, description }) => {
						setRealms((prev) =>
							prev.map((r) =>
								r.id === activeRealm.id
									? {
											...r,
											spaces: r.spaces.map((s) =>
												s.id === activeSpace.id ? { ...s, name, description } : s
											),
										}
									: r
							)
						)
						showToast('Space updated')
					}}
					onSavePersona={async (nextPersona) => {
						if (session?.access_token && isLiveId(activeSpace.id)) {
							const payload = {
								tag: nextPersona.tag || undefined,
								display_name: nextPersona.title || undefined,
								is_anonymous: nextPersona.is_anonymous,
							}
							try {
								await updateSpaceIdentity(activeSpace.id, payload)
							} catch (err) {
								if (err instanceof ApiError && err.status === 404) {
									await joinSpace(activeSpace.id)
									await updateSpaceIdentity(activeSpace.id, payload)
								} else {
									throw err
								}
							}
						}
						setPersonasBySpace((prev) => ({
							...prev,
							[activeSpace.id]: nextPersona,
						}))
					}}
					onClose={() => setSpaceDrawerOpen(false)}
				/>
			)}

			{/* CREATE REALM MODAL */}
			{createRealmOpen && (
				<CreateRealmModal
					onClose={() => setCreateRealmOpen(false)}
					onSubmit={async (params) => {
						if (session?.access_token) {
							const created = await createRealm(params)
							const mapped = mapApiRealm(created, [])
							setRealms((prev) => [mapped, ...prev])
							setActiveRealmId(mapped.id)
							setActiveSpaceId(mapped.spaces[0].id)
							return created
						}
						const localId = `realm-${Date.now()}`
						const defaultSpace: Space = {
							id: `space-${Date.now()}`,
							realmId: localId,
							name: 'General',
							slug: 'general',
							orbGradient: ORB_GRADIENTS[realms.length % ORB_GRADIENTS.length],
							kind: 'community',
						}
						const newRealm: Realm = {
							id: localId,
							name: params.name,
							slug: params.slug,
							description: params.description,
							coverUrl: params.banner_url || DEFAULT_COVER,
							accentColor: '#8b5cf6',
							spaces: [defaultSpace],
						}
						setRealms((prev) => [newRealm, ...prev])
						setActiveRealmId(newRealm.id)
						setActiveSpaceId(defaultSpace.id)
					}}
				/>
			)}

			{/* CREATE SPACE MODAL */}
			{createSpaceOpen && (
				<CreateSpaceModal
					realmId={activeRealm.id}
					realmName={activeRealm.name}
					currentSpaceCount={activeRealm.spaces.length}
					onClose={() => setCreateSpaceOpen(false)}
					onSubmit={async (params) => {
						if (session?.access_token && isLiveId(activeRealm.id)) {
							const created = await createSpace(params)
							const mapped = mapApiSpace(created, activeRealm.spaces.length)
							setRealms((prev) =>
								prev.map((r) =>
									r.id === activeRealm.id ? { ...r, spaces: [...r.spaces, mapped] } : r
								)
							)
							setActiveSpaceId(mapped.id)
							return created
						}
						const newSpace: Space = {
							id: `space-${Date.now()}`,
							realmId: activeRealm.id,
							name: params.name,
							slug: params.slug,
							description: params.description,
							orbGradient: ORB_GRADIENTS[activeRealm.spaces.length % ORB_GRADIENTS.length],
							kind: (params.kind as Space['kind']) || 'community',
						}
						setRealms((prev) =>
							prev.map((r) =>
								r.id === activeRealm.id ? { ...r, spaces: [...r.spaces, newSpace] } : r
							)
						)
						setActiveSpaceId(newSpace.id)
					}}
				/>
			)}

			{settingsOpen && <SettingsSheet viewMode={viewMode} onClose={() => setSettingsOpen(false)} />}

			{scheduleOpen && draft.trim() && (
				<ScheduleMessageSheet
					draftText={draft.trim()}
					onSchedule={(sendAt) => {
						const item: ScheduledMessageItem = {
							id: `sched-${Date.now()}`,
							spaceId: activeSpace.id,
							content: draft.trim(),
							sendAt,
						}
						setScheduledMessages((prev) => [...prev, item].sort((a, b) => a.sendAt - b.sendAt))
						setDraft('')
						setScheduleOpen(false)
						showToast(
							`Scheduled for ${new Date(sendAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
						)
					}}
					onClose={() => setScheduleOpen(false)}
				/>
			)}

			{lightboxImage && (
				<ImageLightbox
					url={lightboxImage.url}
					filename={lightboxImage.filename}
					onClose={() => setLightboxImage(null)}
				/>
			)}
		</div>
	)
}
