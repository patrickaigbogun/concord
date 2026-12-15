import tauriConfig from '../../src-tauri/tauri.conf.json'
import { hapticTap } from '../../lib/haptics'
import type { ChatMessage, RoomViewMode, Space } from '../../lib/types'

export function MessageContextMenu({
	msg,
	x,
	y,
	isKept,
	onClose,
	onReply,
	onEdit,
	onCopy,
	onSelect,
	onForward,
	onToggleKeep,
	onCheckInfo,
	onDelete,
}: {
	msg: ChatMessage
	x: number
	y: number
	isKept: boolean
	onClose: () => void
	onReply: (msg: ChatMessage) => void
	onEdit: (msg: ChatMessage) => void
	onCopy: (msg: ChatMessage) => void
	onSelect: (msgId: string) => void
	onForward: (msg: ChatMessage) => void
	onToggleKeep: (msgId: string) => void
	onCheckInfo: (msg: ChatMessage) => void
	onDelete: (msgId: string) => void
}) {
	return (
		<div
			data-no-pane-swipe="true"
			onClick={onClose}
			className="fixed inset-0 z-50 bg-transparent"
		>
			<div
				onClick={(e) => e.stopPropagation()}
				style={{ left: `${x}px`, top: `${y}px` }}
				className="fixed w-[228px]"
			>
				{/* Elevated Context Menu Popover */}
				<div className="rounded-2xl bg-[var(--surface)] py-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.78)]">
					<button
						type="button"
						onClick={() => onReply(msg)}
						className="w-full px-4 py-2.5 text-left text-[15px] font-medium text-[var(--c-ink)] hover:bg-[var(--c-coffee-hover)] flex items-center justify-between cursor-pointer"
					>
						<span>Reply</span>
						<svg className="w-5 h-5 text-[var(--text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
							<polyline points="9 17 4 12 9 7" />
							<path d="M20 18v-2a4 4 0 0 0-4-4H4" />
						</svg>
					</button>

					{msg.isSelf && Boolean(msg.content) && (
						<button
							type="button"
							onClick={() => onEdit(msg)}
							className="w-full px-4 py-2.5 text-left text-[15px] font-medium text-[var(--c-ink)] hover:bg-[var(--c-coffee-hover)] flex items-center justify-between cursor-pointer"
						>
							<span>Edit</span>
							<svg className="w-5 h-5 text-[var(--text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
								<path d="M12 20h9" />
								<path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
							</svg>
						</button>
					)}

					{(msg.content || msg.attachment?.url) && (
						<button
							type="button"
							onClick={() => onCopy(msg)}
							className="w-full px-4 py-2.5 text-left text-[15px] font-medium text-[var(--c-ink)] hover:bg-[var(--c-coffee-hover)] flex items-center justify-between cursor-pointer"
						>
							<span>
								{msg.content
									? 'Copy text'
									: msg.attachment?.contentType === 'image/gif' || /\.gif(\?|$)/i.test(msg.attachment?.url || '')
										? 'Copy GIF link'
										: 'Copy link'}
							</span>
							<svg className="w-5 h-5 text-[var(--text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
								<rect x="9" y="9" width="13" height="13" rx="2" />
								<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
							</svg>
						</button>
					)}

					<button
						type="button"
						onClick={() => {
							hapticTap()
							onSelect(msg.id)
						}}
						className="w-full px-4 py-2.5 text-left text-[15px] font-medium text-[var(--c-ink)] hover:bg-[var(--c-coffee-hover)] flex items-center justify-between cursor-pointer"
					>
						<span>Select message</span>
						<svg className="w-5 h-5 text-[var(--text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
							<circle cx="12" cy="12" r="9" />
							<polyline points="9 12 11 14 15 10" />
						</svg>
					</button>

					<button
						type="button"
						onClick={() => {
							hapticTap()
							onForward(msg)
						}}
						className="w-full px-4 py-2.5 text-left text-[15px] font-medium text-[var(--c-ink)] hover:bg-[var(--c-coffee-hover)] flex items-center justify-between cursor-pointer"
					>
						<span>Forward</span>
						<svg className="w-5 h-5 text-[var(--text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
							<polyline points="15 17 20 12 15 7" />
							<path d="M4 18v-2a4 4 0 0 1 4-4h12" />
						</svg>
					</button>

					<button
						type="button"
						onClick={() => onToggleKeep(msg.id)}
						className="w-full px-4 py-2.5 text-left text-[15px] font-medium text-[var(--c-ink)] hover:bg-[var(--c-coffee-hover)] flex items-center justify-between cursor-pointer"
					>
						<span>{isKept ? 'Unstar' : 'Star'}</span>
						<svg className="w-5 h-5 text-[var(--accent)]" viewBox="0 0 24 24" fill={isKept ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
							<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
						</svg>
					</button>

					<button
						type="button"
						onClick={() => {
							hapticTap()
							onCheckInfo(msg)
						}}
						className="w-full px-4 py-2.5 text-left text-[15px] font-medium text-[var(--c-ink)] hover:bg-[var(--c-coffee-hover)] flex items-center justify-between cursor-pointer"
					>
						<span>Check</span>
						<svg className="w-5 h-5 text-[var(--text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
							<circle cx="12" cy="12" r="9" />
							<line x1="12" y1="16" x2="12" y2="12" />
							<line x1="12" y1="8" x2="12.01" y2="8" />
						</svg>
					</button>

					<button
						type="button"
						onClick={() => onDelete(msg.id)}
						className="w-full px-4 py-2.5 text-left text-[15px] font-medium text-red-400 hover:bg-red-500/10 flex items-center justify-between cursor-pointer"
					>
						<span>Delete</span>
						<svg className="w-5 h-5 text-red-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
							<polyline points="3 6 5 6 21 6" />
							<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
						</svg>
					</button>
				</div>
			</div>
		</div>
	)
}

export function MessageInfoPopover({
	msg,
	onClose,
}: {
	msg: ChatMessage
	onClose: () => void
}) {
	return (
		<div
			data-no-pane-swipe="true"
			onClick={onClose}
			className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4"
		>
			<div
				onClick={(e) => e.stopPropagation()}
				className="w-full max-w-xs rounded-2xl bg-[var(--surface)] p-5 space-y-3.5 shadow-[0_18px_48px_rgba(0,0,0,0.78)]"
			>
				<div className="flex items-center justify-between">
					<h3 className="text-[16px] font-bold text-[var(--text-bright)]">Message Info</h3>
					<button
						type="button"
						onClick={onClose}
						className="text-[13px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-bright)] cursor-pointer"
					>
						Close
					</button>
				</div>
				<div className="space-y-2.5 text-[14px]">
					<div className="flex items-center justify-between">
						<span className="text-[var(--text-muted)]">Author</span>
						<span className="font-semibold text-[var(--text-bright)]">{msg.authorName}</span>
					</div>
					<div className="flex items-center justify-between">
						<span className="text-[var(--text-muted)]">Sent</span>
						<span className="font-semibold text-[var(--text-bright)]">{msg.createdAt}</span>
					</div>
					<div className="flex items-center justify-between">
						<span className="text-[var(--text-muted)]">Read</span>
						<span className="font-semibold text-[var(--accent)]">
							{msg.isSelf ? 'Delivered' : msg.createdAt}
						</span>
					</div>
					<div className="flex items-center justify-between">
						<span className="text-[var(--text-muted)]">Edited</span>
						<span className="font-semibold text-[var(--text-muted)]">
							{msg.editedAt ? msg.editedAt : 'Not edited'}
						</span>
					</div>
				</div>
			</div>
		</div>
	)
}

export function ForwardMessageSheet({
	spaces,
	onForwardToSpace,
	onClose,
}: {
	spaces: Space[]
	onForwardToSpace: (space: Space) => void
	onClose: () => void
}) {
	return (
		<div
			data-no-pane-swipe="true"
			onClick={onClose}
			className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-4"
		>
			<div
				onClick={(e) => e.stopPropagation()}
				className="w-full max-w-sm rounded-3xl bg-[var(--bg-chrome)] p-5 space-y-4 shadow-2xl"
			>
				<div className="flex items-center justify-between">
					<h3 className="text-[17px] font-bold text-[var(--text-bright)]">Forward to Space</h3>
					<button
						type="button"
						onClick={onClose}
						className="text-[14px] text-[var(--text-muted)] hover:text-[var(--text-bright)] cursor-pointer"
					>
						Close
					</button>
				</div>
				<div className="space-y-1.5 max-h-64 overflow-y-auto no-scrollbar">
					{spaces.map((sp) => (
						<button
							key={sp.id}
							type="button"
							onClick={() => onForwardToSpace(sp)}
							className="w-full flex items-center gap-3 p-3 rounded-2xl bg-[var(--bg-active)] hover:bg-[var(--bg-active-hover)] text-left cursor-pointer transition"
						>
							<span className={`w-9 h-9 rounded-full bg-gradient-to-br ${sp.orbGradient} flex items-center justify-center text-[13px] font-bold text-white shrink-0`}>
								{sp.name[0]}
							</span>
							<span className="text-[15px] font-semibold text-[var(--text-bright)] truncate">{sp.name}</span>
						</button>
					))}
				</div>
			</div>
		</div>
	)
}

export function SettingsSheet({
	viewMode,
	onClose,
}: {
	viewMode: RoomViewMode
	onClose: () => void
}) {
	return (
		<div
			data-no-pane-swipe="true"
			onClick={onClose}
			className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-4"
		>
			<div
				onClick={(e) => e.stopPropagation()}
				className="w-full max-w-sm rounded-3xl bg-[var(--bg-chrome)] p-5 space-y-4 shadow-2xl"
			>
				<div className="flex items-center justify-between">
					<h3 className="text-[19px] font-bold text-[var(--text-bright)] font-heading">Settings</h3>
					<button
						type="button"
						onClick={onClose}
						className="w-9 h-9 rounded-full bg-[var(--bg-active)] text-[var(--text)] hover:text-[var(--text-bright)] flex items-center justify-center cursor-pointer"
					>
						<svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
							<path d="M18 6L6 18" />
							<path d="M6 6l12 12" />
						</svg>
					</button>
				</div>

				<div className="space-y-2">
					<a
						href="https://id.dexx.systems/profile"
						target="_blank"
						rel="noopener noreferrer"
						className="w-full flex items-center justify-between px-4 py-3.5 rounded-2xl bg-[var(--bg-active)] hover:bg-[var(--bg-active-hover)] text-[15px] font-semibold text-[var(--text-bright)] transition"
					>
						<span>Concord ID Profile</span>
						<span className="text-[13px] text-[var(--text-muted)]">Open</span>
					</a>

					<div className="flex items-center justify-between px-4 py-3.5 rounded-2xl bg-[var(--bg-active)] text-[15px] text-[var(--text)]">
						<span className="font-semibold">Default Realms View</span>
						<span className="text-[13px] text-[var(--accent)] font-semibold">
							{viewMode === 'grid-visual' ? 'Orbs' : viewMode === 'grid-titled' ? 'Cards' : 'List'}
						</span>
					</div>

					<div className="flex items-center justify-between px-4 py-3.5 rounded-2xl bg-[var(--bg-active)] text-[15px] text-[var(--text)]">
						<span className="font-semibold">Version</span>
						<span className="text-[13px] text-[var(--text-muted)]">Concord {tauriConfig.version}</span>
					</div>
				</div>
			</div>
		</div>
	)
}

export function ImageLightbox({
	url,
	filename,
	onClose,
}: {
	url: string
	filename: string
	onClose: () => void
}) {
	return (
		<div
			onClick={onClose}
			className="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center p-4"
		>
			<button
				type="button"
				onClick={onClose}
				aria-label="Close image"
				className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition"
			>
				<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
					<line x1="18" y1="6" x2="6" y2="18" />
					<line x1="6" y1="6" x2="18" y2="18" />
				</svg>
			</button>
			<img
				src={url}
				alt={filename}
				onClick={(e) => e.stopPropagation()}
				className="max-w-full max-h-[88dvh] rounded-2xl object-contain shadow-2xl"
			/>
		</div>
	)
}

export interface ScheduledMessageItem {
	id: string
	spaceId: string
	content: string
	sendAt: number
}

function toDatetimeLocalValue(ts: number): string {
	const d = new Date(ts)
	const pad = (n: number) => String(n).padStart(2, '0')
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function ScheduleMessageSheet({
	draftText,
	onSchedule,
	onClose,
}: {
	draftText: string
	onSchedule: (sendAt: number) => void
	onClose: () => void
}) {
	const now = Date.now()
	const tonight = new Date()
	tonight.setHours(20, 0, 0, 0)
	if (tonight.getTime() <= now + 60_000) tonight.setDate(tonight.getDate() + 1)

	const tomorrow = new Date()
	tomorrow.setDate(tomorrow.getDate() + 1)
	tomorrow.setHours(9, 0, 0, 0)

	const presets = [
		{ label: 'In 15 minutes', ts: now + 15 * 60_000 },
		{ label: 'In 1 hour', ts: now + 60 * 60_000 },
		{ label: 'Tonight at 8:00 PM', ts: tonight.getTime() },
		{ label: 'Tomorrow at 9:00 AM', ts: tomorrow.getTime() },
	]

	return (
		<div
			data-no-pane-swipe="true"
			onClick={onClose}
			className="fixed inset-0 z-50 bg-black/65 flex items-end sm:items-center justify-center p-0 sm:p-4"
		>
			<div
				onClick={(e) => e.stopPropagation()}
				className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[var(--c-chrome)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl"
			>
				<div className="flex justify-center pb-1 sm:hidden">
					<span className="w-11 h-1.5 rounded-full bg-[var(--c-ink-body)]/20" />
				</div>

				<div className="space-y-1">
					<h3 className="text-[18px] font-bold text-[var(--c-ink)]">Schedule Message</h3>
					<p className="text-[13px] text-[var(--c-ink-muted)] line-clamp-2">“{draftText}”</p>
				</div>

				<div className="space-y-2">
					{presets.map((p) => (
						<button
							key={p.label}
							type="button"
							onClick={() => {
								hapticTap()
								onSchedule(p.ts)
							}}
							className="w-full px-4 py-3 rounded-2xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] flex items-center justify-between text-left transition cursor-pointer"
						>
							<span className="text-[14px] font-semibold text-[var(--c-ink)]">{p.label}</span>
							<span className="text-[12px] text-[var(--c-ink-muted)]">
								{new Date(p.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
							</span>
						</button>
					))}
				</div>

				<form
					onSubmit={(e) => {
						e.preventDefault()
						const input = e.currentTarget.elements.namedItem('customTime') as HTMLInputElement | null
						if (!input?.value) return
						const parsed = new Date(input.value).getTime()
						if (Number.isFinite(parsed) && parsed > Date.now()) {
							hapticTap()
							onSchedule(parsed)
						}
					}}
					className="pt-1 space-y-2.5"
				>
					<label className="block text-[12px] font-semibold text-[var(--c-ink-muted)]">Pick a custom date &amp; time</label>
					<div className="flex items-center gap-2">
						<input
							name="customTime"
							type="datetime-local"
							min={toDatetimeLocalValue(now + 60_000)}
							defaultValue={toDatetimeLocalValue(now + 30 * 60_000)}
							className="flex-1 min-w-0 rounded-xl bg-[var(--c-surface-2)] px-3 py-2.5 text-[14px] text-[var(--c-ink)] focus:outline-none"
						/>
						<button
							type="submit"
							className="px-4 py-2.5 rounded-xl bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] text-[13px] font-bold cursor-pointer shrink-0 transition"
						>
							Set
						</button>
					</div>
				</form>
			</div>
		</div>
	)
}
