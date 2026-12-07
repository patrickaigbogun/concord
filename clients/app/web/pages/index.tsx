import { useEffect, useRef, useState } from 'react'
import { useNavigate, useQuery } from '@dex/router/client'
import { replaceEmojiShortcodes } from '../../lib/emoji'
import {
	ApiError,
	acceptRealmInvite,
	addReaction,
	createRealm,
	createSpace,
	declineRealmInvite,
	fetchFiles,
	fetchMedia,
	fetchMessages,
	fetchPendingInvites,
	fetchRealms,
	fetchSpaces,
	joinSpace,
	removeReaction,
	sendMessage,
	updateSpaceIdentity,
	type ApiFileAsset,
	type ApiMessage,
	type ApiPendingInvite,
	type ApiRealm,
	type ApiSpace,
} from '../../lib/api'
import {
	clearWorkspaceSnapshot,
	loadWorkspaceSnapshot,
	saveWorkspaceSnapshot,
} from '../../lib/stateSnapshot'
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
import { requestNotificationPermission, sendSystemNotification } from '../../lib/notifications'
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
import { InviteMembersModal, type InviteTarget } from '../components/InviteMembersModal'
import { LeftRealmsPanel } from '../components/LeftRealmsPanel'
import { MessageComposer } from '../components/MessageComposer'
import { RightSpacePanel } from '../components/RightSpacePanel'
import { SpaceDetailsDrawer, type SpacePersonaState } from '../components/SpaceDetailsDrawer'
import { SpaceOrbBar } from '../components/SpaceOrbBar'
import { StickerGifTray } from '../components/StickerGifTray'
import { appToast } from '../components/ToastProvider'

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

function extractMediaAttachmentFromMessage(
	m: ApiMessage,
	createdAt: string
): { content: string; attachment?: FileAsset } {
	const raw = (m.content || '').trim()
	if (!raw) return { content: '' }

	const lines = raw.split('\n')
	const firstLine = lines[0].trim()
	const isDirectUrl = /^https?:\/\/\S+$/i.test(firstLine)
	if (!isDirectUrl) return { content: m.content }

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

	const createdAt = formatTime(m.inserted_at ?? m.created_at)
	const parsed = extractMediaAttachmentFromMessage(m, createdAt)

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
		createdAt,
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
	const navigate = useNavigate()
	const query = useQuery()
	const [initialBoot] = useState(() => {
		const s = getSession()
		const snap = s?.user?.id ? loadWorkspaceSnapshot(s.user.id) : null
		return { session: s, snap }
	})
	const [session, setSession] = useState<ConcordSession | null>(() => initialBoot.session)
	const [viewMode, setViewMode] = useState<RoomViewMode>(() => {
		if (typeof window === 'undefined') return 'grid-visual'
		const saved = localStorage.getItem(VIEW_MODE_KEY)
		if (saved === 'grid-titled' || saved === 'grid-visual' || saved === 'list') return saved
		return 'grid-visual'
	})
	const [settingsOpen, setSettingsOpen] = useState(false)
	const [demoMode, setDemoMode] = useState(false)
	const [loadingRealms, setLoadingRealms] = useState(false)
	const [realms, setRealms] = useState<Realm[]>(() => initialBoot.snap?.realms || [])
	const [activeRealmId, setActiveRealmId] = useState(() => initialBoot.snap?.activeRealmId || '')
	const [activeSpaceId, setActiveSpaceId] = useState(() => initialBoot.snap?.activeSpaceId || '')

	const [messagesBySpace, setMessagesBySpace] = useState<Record<string, ChatMessage[]>>(
		() => initialBoot.snap?.messagesBySpace || {}
	)
	const [filesBySpace, setFilesBySpace] = useState<Record<string, FileAsset[]>>({})
	const [personasBySpace, setPersonasBySpace] = useState<Record<string, SpacePersonaState>>({})
	const [pendingInvites, setPendingInvites] = useState<ApiPendingInvite[]>([])
	const [syncTick, setSyncTick] = useState(0)

	const enterDemoMode = () => {
		setDemoMode(true)
		setRealms(INITIAL_REALMS)
		setActiveRealmId(INITIAL_REALMS[0].id)
		setActiveSpaceId(INITIAL_REALMS[0].spaces[0].id)
		setMessagesBySpace(INITIAL_MESSAGES)
		setFilesBySpace(INITIAL_FILES)
	}

	const exitToBlankState = () => {
		setDemoMode(false)
		setRealms([])
		setActiveRealmId('')
		setActiveSpaceId('')
		setMessagesBySpace({})
		setFilesBySpace({})
	}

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
	const [inviteTarget, setInviteTarget] = useState<InviteTarget | null>(null)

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

	const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	const longPressOriginRef = useRef<{ x: number; y: number } | null>(null)
	const longPressTriggeredRef = useRef(false)
	const lastTapRef = useRef<{ msgId: string; time: number } | null>(null)
	const replyPulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	const composerInputRef = useRef<HTMLInputElement>(null)

	// Realtime socket state
	const socketRef = useRef<ConcordSocket | null>(null)
	const [socketState, setSocketState] = useState<SocketConnectionState>('disconnected')

	// Mobile 3-panel spatial state
	const [mobilePane, setMobilePane] = useState<'left' | 'center' | 'right'>('center')
	const touchStartRef = useRef<{ x: number; y: number } | null>(null)
	const messagesEndRef = useRef<HTMLDivElement>(null)

	const activeRealm: Realm | undefined = realms.find((r) => r.id === activeRealmId) || realms[0]
	const activeSpace: Space | undefined = activeRealm
		? activeRealm.spaces.find((s) => s.id === activeSpaceId) || activeRealm.spaces[0]
		: undefined
	const activeSpaceIdSafe = activeSpace?.id || ''
	const messages = activeSpaceIdSafe ? messagesBySpace[activeSpaceIdSafe] || [] : []
	const spaceFiles = activeSpaceIdSafe ? filesBySpace[activeSpaceIdSafe] || [] : []
	const activePersona: SpacePersonaState = (activeSpaceIdSafe && personasBySpace[activeSpaceIdSafe]) || {
		title: session?.user.display_name || 'You',
		mood: '',
		tag: session?.user.username || '',
		is_anonymous: false,
	}

	const showToast = (msg: string, kind: 'success' | 'error' = 'success') => {
		if (kind === 'error') appToast.error(msg)
		else appToast.success(msg)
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

	// Hydrate Realms & Spaces when signed in (or load Demo workspace for the demo test account)
	useEffect(() => {
		if (!session?.access_token) return
		if (session.user.username?.toLowerCase() === 'demo') {
			enterDemoMode()
			return
		}
		let cancelled = false
		setDemoMode(false)
		setLoadingRealms(true)

		;(async () => {
			try {
				const apiRealms = await fetchRealms()
				if (cancelled) return

				if (!apiRealms.length) {
					setRealms([])
					setActiveRealmId('')
					setActiveSpaceId('')
					setMessagesBySpace({})
					setFilesBySpace({})
					return
				}

				const hydrated: Realm[] = await Promise.all(
					apiRealms.map(async (r) => {
						try {
							let spList = await fetchSpaces(r.id)
							if (spList.length === 0) {
								try {
									const createdSpace = await createSpace({
										realm_id: r.id,
										name: 'General',
										slug: 'general',
										kind: 'community',
									})
									spList = [createdSpace]
								} catch {
									// leave empty if user lacks permission to create a space
								}
							}
							return mapApiRealm(
								r,
								spList.map((sp, i) => mapApiSpace(sp, i))
							)
						} catch {
							return mapApiRealm(r, [])
						}
					})
				)

				if (!cancelled) {
					const qRealm = query.get('realm')
					const qSpace = query.get('space')
					setRealms(hydrated)
					setActiveRealmId((prevRealmId) => {
						const byQuery = qRealm && hydrated.find((r) => r.id === qRealm || r.slug === qRealm)
						if (byQuery) return byQuery.id
						const kept = prevRealmId && hydrated.find((r) => r.id === prevRealmId)
						return kept ? kept.id : hydrated[0].id
					})
					setActiveSpaceId((prevSpaceId) => {
						const targetRealm =
							(qRealm && hydrated.find((r) => r.id === qRealm || r.slug === qRealm)) ||
							hydrated.find((r) => r.spaces.some((s) => s.id === prevSpaceId)) ||
							hydrated[0]
						const byQuery = qSpace && targetRealm.spaces.find((s) => s.id === qSpace || s.slug === qSpace)
						if (byQuery) return byQuery.id
						const kept = prevSpaceId && targetRealm.spaces.find((s) => s.id === prevSpaceId)
						return kept ? kept.id : targetRealm.spaces[0]?.id || ''
					})
				}
			} catch (err) {
				if (!cancelled) {
					showToast(err instanceof Error ? err.message : 'Could not load Realms', 'error')
				}
			} finally {
				if (!cancelled) setLoadingRealms(false)
			}
		})()

		return () => {
			cancelled = true
		}
	}, [session?.access_token, session?.user.username, syncTick])

	// Fetch pending Realm invites on boot & resume
	useEffect(() => {
		if (!session?.access_token || session.user.username.toLowerCase() === 'demo') {
			setPendingInvites([])
			return
		}
		let cancelled = false
		fetchPendingInvites()
			.then((list) => {
				if (!cancelled) setPendingInvites(list)
			})
			.catch(() => {})
		return () => {
			cancelled = true
		}
	}, [session?.access_token, session?.user.username, syncTick])

	// Silently refresh workspace & invites when returning from background
	useEffect(() => {
		if (typeof document === 'undefined' || !session?.access_token) return
		const onVisible = () => {
			if (document.visibilityState === 'visible') {
				setSyncTick((n) => n + 1)
			}
		}
		document.addEventListener('visibilitychange', onVisible)
		return () => document.removeEventListener('visibilitychange', onVisible)
	}, [session?.access_token])

	// Persist local workspace snapshot for instant 0ms resume on next launch
	useEffect(() => {
		if (!session?.user.id || demoMode || realms.length === 0) return
		saveWorkspaceSnapshot(session.user.id, {
			realms,
			activeRealmId,
			activeSpaceId,
			messagesBySpace,
		})
	}, [session?.user.id, demoMode, realms, activeRealmId, activeSpaceId, messagesBySpace])

	const handleAcceptInvite = async (realmId: string) => {
		try {
			const res = await acceptRealmInvite(realmId)
			setPendingInvites((prev) => prev.filter((inv) => inv.realm_id !== realmId))
			showToast(`Joined ${res.realm?.name || 'Realm'}`, 'success')
			setSyncTick((n) => n + 1)
			setActiveRealmId(realmId)
			setMobilePane('center')
		} catch (err) {
			showToast(err instanceof Error ? err.message : 'Could not accept invite', 'error')
		}
	}

	const handleDeclineInvite = async (realmId: string) => {
		try {
			await declineRealmInvite(realmId)
			setPendingInvites((prev) => prev.filter((inv) => inv.realm_id !== realmId))
			showToast('Invite declined')
		} catch (err) {
			showToast(err instanceof Error ? err.message : 'Could not decline invite', 'error')
		}
	}

	// Hydrate active Space messages and files when live
	useEffect(() => {
		if (!session?.access_token || !activeSpaceIdSafe || !isLiveId(activeSpaceIdSafe)) return
		let cancelled = false

		;(async () => {
			try {
				const [apiMsgs, apiFiles, apiMedia] = await Promise.all([
					fetchMessages(activeSpaceIdSafe).catch(() => []),
					fetchFiles(activeSpaceIdSafe).catch(() => []),
					fetchMedia(activeSpaceIdSafe).catch(() => []),
				])
				if (cancelled) return

				const byId = new Map(apiMsgs.map((m) => [m.id, m]))
				setMessagesBySpace((prev) => ({
					...prev,
					[activeSpaceIdSafe]: apiMsgs.map((m) => mapApiMessage(m, session.user.id, byId)),
				}))
				const combinedFiles = [...apiFiles, ...apiMedia]
				const dedup = new Map<string, FileAsset>()
				for (const f of combinedFiles) {
					dedup.set(f.id, mapApiFile(f))
				}
				setFilesBySpace((prev) => ({
					...prev,
					[activeSpaceIdSafe]: Array.from(dedup.values()),
				}))
			} catch {
				// Graceful fallback
			}
		})()

		return () => {
			cancelled = true
		}
	}, [session?.access_token, session?.user.id, activeSpaceIdSafe])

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
		void requestNotificationPermission()

		return () => {
			unsubState()
			socket.disconnect()
			socketRef.current = null
		}
	}, [session?.access_token])

	// Join active Space channel
	useEffect(() => {
		const socket = socketRef.current
		if (!socket || !session?.access_token || !activeSpaceIdSafe || !isLiveId(activeSpaceIdSafe)) return

		const leave = socket.join(`space:${activeSpaceIdSafe}`, (event, payload) => {
			if (event === 'message_created' && payload?.id) {
				const mapped = mapApiMessage(payload as ApiMessage, session.user.id)
				setMessagesBySpace((prev) => {
					const existing = prev[activeSpaceIdSafe] || []
					if (existing.some((m) => m.id === mapped.id)) return prev
					return { ...prev, [activeSpaceIdSafe]: [...existing, mapped] }
				})
				if (!mapped.isSelf) {
					void sendSystemNotification({
						title: `${mapped.authorName}${activeSpace?.name ? ` · ${activeSpace.name}` : ''}`,
						body: mapped.content || 'Sent an attachment',
						tag: `concord-${activeSpaceIdSafe}`,
					})
				}
			} else if (event === 'reaction_added' && payload?.message_id && payload?.emoji) {
				if (payload.user_id && payload.user_id === session.user.id) return
				setMessagesBySpace((prev) => ({
					...prev,
					[activeSpaceIdSafe]: (prev[activeSpaceIdSafe] || []).map((m) => {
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
	}, [session?.access_token, session?.user.id, activeSpaceIdSafe])

	useEffect(() => {
		messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
	}, [messages.length, activeSpaceIdSafe])

	useEffect(() => {
		setContextMenu(null)
		setInfoMsg(null)
		setSelectionMode(false)
		setSelectedMsgIds(new Set())
		setReplyTo(null)
		setOpenTray('none')
	}, [activeSpaceIdSafe])

	useEffect(() => {
		return () => {
			if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current)
			if (replyPulseTimerRef.current) clearTimeout(replyPulseTimerRef.current)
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

	const sendTextContent = async (rawText: string, targetSpaceId = activeSpaceIdSafe) => {
		const text = rawText.trim()
		if (!text || !targetSpaceId) return

		hapticTap()
		const tempId = newTempId()
		const currentReply = targetSpaceId === activeSpaceIdSafe ? replyTo : null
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
		if (targetSpaceId === activeSpaceIdSafe) {
			setDraft('')
			setReplyTo(null)
		}

		if (session?.access_token && isLiveId(targetSpaceId)) {
			const payload = {
				content: text,
				reply_to_id: currentReply && isLiveId(currentReply.id) ? currentReply.id : undefined,
			}
			try {
				let created: ApiMessage
				try {
					created = await sendMessage(targetSpaceId, payload)
				} catch (err) {
					if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
						await joinSpace(targetSpaceId)
						created = await sendMessage(targetSpaceId, payload)
					} else {
						throw err
					}
				}
				setMessagesBySpace((prev) => {
					const list = prev[targetSpaceId] || []
					const alreadyArrivedViaWs = list.some((m) => m.id === created.id)
					const next = alreadyArrivedViaWs
						? list.filter((m) => m.id !== tempId)
						: list.map((m) => (m.id === tempId ? { ...m, id: created.id } : m))
					return { ...prev, [targetSpaceId]: next }
				})
			} catch (err) {
				setMessagesBySpace((prev) => ({
					...prev,
					[targetSpaceId]: (prev[targetSpaceId] || []).filter((m) => m.id !== tempId),
				}))
				showToast(err instanceof Error ? err.message : 'Could not send message', 'error')
			}
		}
	}

	const handleSendMessage = async (e?: React.FormEvent) => {
		e?.preventDefault()
		if (stagedAttachments.length > 0) {
			if (isSendingStaged) return
			setIsSendingStaged(true)
			const items = [...stagedAttachments]
			const singleCaption = items.length === 1 ? replaceEmojiShortcodes(draft.trim()) || undefined : undefined
			setStagedAttachments([])
			setDraft('')
			setOpenTray('none')
			try {
				for (const item of items) {
					const asset = await uploadStagedAttachment(item, activeSpaceIdSafe)
					await handleSendAsset(asset, singleCaption)
				}
			} catch (err) {
				showToast(err instanceof Error ? err.message : 'Upload failed', 'error')
			} finally {
				setIsSendingStaged(false)
			}
			return
		}
		await sendTextContent(replaceEmojiShortcodes(draft))
	}

	const handleSendAsset = async (asset: FileAsset, caption?: string) => {
		const targetSpaceId = activeSpaceIdSafe
		if (!targetSpaceId) return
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
			const payload = {
				content: content ? `${asset.url}\n${content}` : asset.url,
				type: backendType as 'media' | 'file',
			}
			try {
				let created: ApiMessage
				try {
					created = await sendMessage(targetSpaceId, payload)
				} catch (err) {
					if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
						await joinSpace(targetSpaceId)
						created = await sendMessage(targetSpaceId, payload)
					} else {
						throw err
					}
				}
				setMessagesBySpace((prev) => {
					const list = prev[targetSpaceId] || []
					const alreadyArrivedViaWs = list.some((m) => m.id === created.id)
					const next = alreadyArrivedViaWs
						? list.filter((m) => m.id !== tempId)
						: list.map((m) => (m.id === tempId ? { ...m, id: created.id } : m))
					return { ...prev, [targetSpaceId]: next }
				})
			} catch (err) {
				showToast(err instanceof Error ? err.message : 'Could not send attachment', 'error')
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
		if (!activeSpaceIdSafe) return
		hapticTap()
		const idSet = new Set(ids)
		setMessagesBySpace((prev) => ({
			...prev,
			[activeSpaceIdSafe]: (prev[activeSpaceIdSafe] || []).filter((m) => !idSet.has(m.id)),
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
				spaceId: activeSpaceIdSafe,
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
		activeSpaceId: activeSpaceIdSafe,
		hasSession: Boolean(session?.access_token),
		onBeforeStart: () => {
			setOpenTray('none')
			setOrbBarExpanded(false)
		},
		onSendAsset: handleSendAsset,
		onError: (msg) => showToast(msg, 'error'),
	})

	useEffect(() => {
		voice.cancel()
	}, [activeSpaceIdSafe, voice.cancel])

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

	// Production blank welcome screen when signed out and not in Demo mode
	if (!session && !demoMode) {
		return (
			<div className="h-[100dvh] w-full bg-[var(--c-bg)] text-[var(--c-ink-body)] flex flex-col items-center justify-center px-6 text-center select-none">
				<div className="max-w-sm w-full space-y-7">
					<div className="flex flex-col items-center gap-4">
						<svg className="w-16 h-16 text-[var(--c-ink)]" viewBox="0 0 100 100" fill="none" aria-label="Concord">
							<g transform="translate(10 0)">
								<path d="M 68 22 A 38 38 0 1 0 68 78" stroke="currentColor" strokeWidth="12" strokeLinecap="round" />
								<circle cx="50" cy="50" r="16" stroke="currentColor" strokeWidth="10" />
							</g>
						</svg>
						<div className="space-y-2">
							<h1 className="text-[30px] font-bold tracking-tight text-[var(--c-ink)] font-heading">
								Concord
							</h1>
							<p className="text-[15px] text-[var(--c-ink-muted)] leading-relaxed">
								Sign in to open your Realms and Spaces.
							</p>
						</div>
					</div>

					<div className="space-y-3">
						<button
							type="button"
							onClick={() => {
								hapticTap()
								startSignIn()
							}}
							className="w-full py-3.5 px-6 rounded-full bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] text-[15px] font-bold transition cursor-pointer"
						>
							Sign in with Concord ID
						</button>

						<button
							type="button"
							onClick={() => {
								hapticTap()
								enterDemoMode()
							}}
							className="w-full py-3 px-6 rounded-full bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[var(--c-ink-body)] text-[14px] font-semibold transition cursor-pointer"
						>
							Try Demo Workspace
						</button>
					</div>
				</div>
			</div>
		)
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
			className="h-[100dvh] w-full overflow-hidden bg-[var(--c-bg)] text-[var(--c-ink-body)] flex relative select-none"
		>
			{/* LEFT PANEL: Visual Realms Grid (Sits underneath main stage on mobile for Claude-style push-slide reveal) */}
			<div
				className={`fixed inset-y-0 left-0 z-10 w-[82vw] max-w-[320px] lg:static lg:z-auto lg:w-[292px] transition-opacity duration-300 ${
					mobilePane === 'left' ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none lg:opacity-100 lg:pointer-events-auto'
				}`}
			>
				<LeftRealmsPanel
					realms={realms}
					activeRealmId={activeRealm?.id || ''}
					viewMode={viewMode}
					onChangeViewMode={handleChangeViewMode}
					onSelectRealm={handleSelectRealm}
					onCreateRealm={() => setCreateRealmOpen(true)}
					onOpenSettings={() => navigate('/settings')}
					pendingInvites={pendingInvites}
					onAcceptInvite={(realmId) => void handleAcceptInvite(realmId)}
					onDeclineInvite={(realmId) => void handleDeclineInvite(realmId)}
					session={session}
					onSignIn={() => startSignIn()}
					onSignOut={() => {
						clearWorkspaceSnapshot(session?.user.id)
						clearSession()
						setSession(null)
						exitToBlankState()
						setPersonasBySpace({})
					}}
				/>
			</div>

			{/* CENTER STAGE: Active Space Conversation or Blank State (Slides smoothly like Claude mobile sidebar) */}
			<main
				onClick={() => {
					if (mobilePane !== 'center') setMobilePane('center')
				}}
				className={`flex-1 min-w-0 h-full flex flex-col bg-[var(--c-bg)] relative z-20 transition-[transform,border-radius] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:translate-x-0 lg:rounded-none ${
					mobilePane === 'left'
						? 'translate-x-[82vw] sm:translate-x-[320px] rounded-l-3xl shadow-[-18px_0_48px_rgba(0,0,0,0.75)] overflow-hidden'
						: mobilePane === 'right'
							? '-translate-x-[84vw] sm:-translate-x-[340px] rounded-r-3xl shadow-[18px_0_48px_rgba(0,0,0,0.75)] overflow-hidden'
							: 'translate-x-0'
				}`}
			>
				{!activeRealm || !activeSpace ? (
					<div className="flex-1 flex flex-col items-center justify-center px-6 text-center space-y-5">
						<svg className="w-12 h-12 text-[var(--c-accent)]" viewBox="0 0 100 100" fill="none" aria-label="Concord">
							<g transform="translate(10 0)">
								<path d="M 68 22 A 38 38 0 1 0 68 78" stroke="currentColor" strokeWidth="12" strokeLinecap="round" />
								<circle cx="50" cy="50" r="16" stroke="currentColor" strokeWidth="10" />
							</g>
						</svg>
						<div className="space-y-1.5 max-w-xs">
							<h2 className="text-[22px] font-bold text-[var(--c-ink)] font-heading">
								{loadingRealms ? 'Loading your Realms…' : 'No Realms yet'}
							</h2>
							<p className="text-[14px] text-[var(--c-ink-muted)]">
								{loadingRealms
									? 'Syncing your spaces from Concord.'
									: 'Create your first Realm to start writing and sharing.'}
							</p>
						</div>
						{!loadingRealms && pendingInvites.length > 0 && (
							<div className="w-full max-w-xs space-y-2 text-left">
								<div className="text-[12px] font-semibold text-[var(--c-accent)] text-center">
									You have {pendingInvites.length} pending {pendingInvites.length === 1 ? 'invite' : 'invites'}
								</div>
								{pendingInvites.map((inv) => (
									<div
										key={inv.realm_id}
										className="rounded-2xl bg-[var(--c-surface-2)] p-3 flex items-center justify-between gap-2.5"
									>
										<div className="min-w-0">
											<div className="text-[14px] font-semibold text-[var(--c-ink)] truncate">
												{inv.realm?.name || 'Realm'}
											</div>
											<div className="text-[11px] text-[var(--c-ink-muted)]">
												{inv.is_curator ? 'Curator' : 'Member'}
											</div>
										</div>
										<div className="flex items-center gap-1.5 shrink-0">
											<button
												type="button"
												onClick={() => void handleAcceptInvite(inv.realm_id)}
												className="px-3 py-1.5 rounded-xl bg-[var(--c-accent)] text-[var(--c-bg)] text-[12px] font-bold cursor-pointer"
											>
												Accept
											</button>
											<button
												type="button"
												onClick={() => void handleDeclineInvite(inv.realm_id)}
												className="px-2.5 py-1.5 rounded-xl bg-[var(--c-coffee)] text-[var(--c-ink-body)] text-[12px] font-semibold cursor-pointer"
											>
												Decline
											</button>
										</div>
									</div>
								))}
							</div>
						)}

						{!loadingRealms && (
							<div className="flex flex-wrap items-center justify-center gap-3">
								<button
									type="button"
									onClick={() => {
										hapticTap()
										setCreateRealmOpen(true)
									}}
									className="px-6 py-3 rounded-full bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] text-[14px] font-bold transition cursor-pointer"
								>
									Create your first Realm
								</button>
								<button
									type="button"
									onClick={() => {
										hapticTap()
										setMobilePane('left')
									}}
									className="px-5 py-3 rounded-full bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[var(--c-ink-body)] text-[14px] font-semibold transition cursor-pointer lg:hidden"
								>
									Open Realms
								</button>
							</div>
						)}
					</div>
				) : (
					<>
				{/* Transparent Floating Top Bar: ONLY the Centered Floating Space Orb + Pill Name */}
				{selectionMode ? (
					<header className="px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 flex items-center justify-between gap-3 shrink-0 bg-[#241f1b] z-20">
						<button
							type="button"
							onClick={() => {
								setSelectionMode(false)
								setSelectedMsgIds(new Set())
							}}
							className="text-[14px] font-semibold text-[var(--c-ink-muted)] hover:text-[var(--c-ink)] cursor-pointer"
						>
							Cancel
						</button>
						<span className="text-[15px] font-bold text-[var(--c-ink)]">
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
					<header className="relative z-20 shrink-0 pt-[max(0.7rem,env(safe-area-inset-top))] pb-2.5 flex justify-center bg-[var(--c-bg)]">
						<button
							type="button"
							onClick={() => {
								hapticTap()
								setSpaceDrawerOpen(true)
							}}
							className="flex flex-col items-center gap-1 group cursor-pointer focus:outline-none"
							title="Space details & persona"
						>
							<div
								className={`w-11 h-11 rounded-full bg-gradient-to-br ${activeSpace.orbGradient} flex items-center justify-center text-[15px] font-bold text-[var(--c-ink)] shadow-lg shadow-black/45 group-hover:scale-105 transition`}
							>
								{activeSpace.name[0]}
							</div>
							<div className="inline-flex items-center gap-1 px-3.5 py-0.5 rounded-full bg-[var(--c-coffee)]/90 backdrop-blur-md shadow-md shadow-black/35 group-hover:bg-[var(--c-coffee-hover)] transition max-w-[200px]">
								<span className="text-[13px] font-semibold text-[var(--c-ink)] truncate">
									{activeSpace.name}
								</span>
							</div>
						</button>
					</header>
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
					showRealmEmptyActions={activeRealm.spaces.length <= 1 && !activeRealm.isDirect}
					onAddMembers={
						isLiveId(activeSpace.id)
							? () =>
									setInviteTarget(
										activeRealm.spaces.length <= 1 && !activeRealm.isDirect
											? { kind: 'realm', id: activeRealm.id, name: activeRealm.name }
											: {
													kind: 'space',
													id: activeSpace.id,
													name: activeSpace.name,
													realmId: activeRealm.id,
												}
									)
							: undefined
					}
					onAddSpace={() => setCreateSpaceOpen(true)}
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
						<div className="pointer-events-auto mx-2.5 mb-1.5 rounded-2xl bg-[var(--c-chrome)]/95 backdrop-blur-md p-3 shadow-xl space-y-2">
							<div className="flex items-center justify-between gap-2">
								<button
									type="button"
									onClick={() => setStagedAttachments([])}
									className="text-[12px] font-semibold text-[var(--c-ink-muted)] hover:text-[var(--c-ink)] cursor-pointer"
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
											className="px-2.5 py-1 rounded-xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[12px] font-semibold text-[var(--c-ink)] cursor-pointer"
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
													? 'bg-[var(--c-accent)] text-[var(--c-bg)]'
													: 'bg-[var(--c-surface-2)] text-[var(--c-ink)]'
											}`}
										>
											1:1
										</button>
									</div>
								)}
							</div>
							<div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
								{stagedAttachments.map((item) => (
									<div key={item.id} className="relative w-16 h-16 rounded-xl overflow-hidden bg-[var(--c-bg)] shrink-0">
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
											<div className="w-full h-full flex items-center justify-center px-1 text-[10px] font-semibold text-[var(--c-accent)] text-center">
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
						stagedAttachments={stagedAttachments}
						onRemoveStaged={(id) =>
							setStagedAttachments((prev) => prev.filter((item) => item.id !== id))
						}
						onClearStaged={() => setStagedAttachments([])}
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
					</>
				)}
			</main>

			{/* RIGHT PANEL: Space Shared Media, Docs & Links (Sits underneath main stage on mobile for push-slide reveal) */}
			{activeSpace && (
				<div
					className={`fixed inset-y-0 right-0 z-10 w-[84vw] max-w-[340px] lg:static lg:z-auto lg:w-[320px] transition-opacity duration-300 ${
						mobilePane === 'right' ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none lg:opacity-100 lg:pointer-events-auto'
					}`}
				>
					<RightSpacePanel space={activeSpace} files={spaceFiles} />
				</div>
			)}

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

			{forwardMsg && activeRealm && (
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
			{spaceDrawerOpen && activeRealm && activeSpace && (
				<SpaceDetailsDrawer
					realm={activeRealm}
					space={activeSpace}
					role="curator"
					persona={activePersona}
					defaultTitle={session?.user.display_name || 'Concord Member'}
					onSelectSpace={(id) => setActiveSpaceId(id)}
					onCreateSpace={() => setCreateSpaceOpen(true)}
					onInviteSpaceMembers={
						isLiveId(activeSpace.id)
							? () =>
									setInviteTarget({
										kind: 'space',
										id: activeSpace.id,
										name: activeSpace.name,
										realmId: activeRealm.id,
									})
							: undefined
					}
					onInviteRealmMembers={
						isLiveId(activeRealm.id) && !activeRealm.isDirect
							? () =>
									setInviteTarget({
										kind: 'realm',
										id: activeRealm.id,
										name: activeRealm.name,
									})
							: undefined
					}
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
							let spList = await fetchSpaces(created.id).catch(() => [])
							if (spList.length === 0) {
								const firstSpace = await createSpace({
									realm_id: created.id,
									name: 'General',
									slug: 'general',
									kind: 'community',
								})
								spList = [firstSpace]
							}
							const mapped = mapApiRealm(
								created,
								spList.map((sp, i) => mapApiSpace(sp, i))
							)
							setRealms((prev) => [mapped, ...prev])
							setActiveRealmId(mapped.id)
							setActiveSpaceId(mapped.spaces[0]?.id || '')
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
			{inviteTarget && (
				<InviteMembersModal
					target={inviteTarget}
					currentUserId={session?.user.id}
					onClose={() => setInviteTarget(null)}
				/>
			)}

			{createSpaceOpen && activeRealm && (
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

			{scheduleOpen && draft.trim() && activeSpace && (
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
