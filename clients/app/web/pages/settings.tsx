import { useEffect, useState } from 'react'
import { useNavigate } from '@dex/router/client'
import { clearSession, getSession, startSignIn, type ConcordSession } from '../../lib/auth'
import { CONCORD_CONFIG, isTauri } from '../../lib/config'
import { clearWorkspaceSnapshot } from '../../lib/stateSnapshot'
import { hapticTap } from '../../lib/haptics'
import { applyTheme, CONCORD_THEMES, getStoredTheme, type ConcordTheme } from '../../lib/theme'
import {
	getNotificationsEnabledPref,
	isNotificationPermissionGranted,
	requestNotificationPermission,
	sendSystemNotification,
	setNotificationsEnabledPref,
} from '../../lib/notifications'
import type { RoomViewMode } from '../../lib/types'
import tauriConfig from '../../src-tauri/tauri.conf.json'
import { appToast } from '../components/ToastProvider'

export const metadata = { title: 'Settings — Concord' }

const VIEW_MODE_KEY = 'concord_realms_view_mode_v2'

export default function SettingsPage() {
	const navigate = useNavigate()
	const [session, setSession] = useState<ConcordSession | null>(null)
	const [activeTheme, setActiveTheme] = useState<ConcordTheme>('pine')
	const [viewMode, setViewMode] = useState<RoomViewMode>('grid-visual')
	const [notifEnabled, setNotifEnabled] = useState(true)
	const [notifGranted, setNotifGranted] = useState(false)

	useEffect(() => {
		setSession(getSession())
		setActiveTheme(getStoredTheme())
		const saved = localStorage.getItem(VIEW_MODE_KEY)
		if (saved === 'grid-titled' || saved === 'grid-visual' || saved === 'list') {
			setViewMode(saved)
		}
		setNotifEnabled(getNotificationsEnabledPref())
		void isNotificationPermissionGranted().then(setNotifGranted)
	}, [])

	const handleToggleNotifications = async () => {
		hapticTap()
		if (!notifEnabled || !notifGranted) {
			const granted = await requestNotificationPermission()
			setNotifGranted(granted)
			if (granted) {
				setNotifEnabled(true)
				setNotificationsEnabledPref(true)
				appToast.success('System notifications enabled')
			} else {
				appToast.error('Notification permission was denied in system settings')
			}
		} else {
			setNotifEnabled(false)
			setNotificationsEnabledPref(false)
			appToast.success('System notifications muted')
		}
	}

	const handleChangeViewMode = (mode: RoomViewMode) => {
		hapticTap()
		setViewMode(mode)
		localStorage.setItem(VIEW_MODE_KEY, mode)
		appToast.success('Realms layout updated')
	}

	const handleBack = () => {
		hapticTap()
		if (typeof window !== 'undefined' && window.history.length > 1) {
			window.history.back()
		} else {
			navigate('/')
		}
	}

	return (
		<div className="min-h-[100dvh] w-full bg-[var(--c-bg)] text-[var(--c-ink-body)] flex flex-col pt-[env(safe-area-inset-top)] pb-[max(2rem,env(safe-area-inset-bottom))] select-none">
			<header className="px-5 pt-4 pb-3 flex items-center justify-between max-w-xl w-full mx-auto">
				<button
					type="button"
					onClick={handleBack}
					className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[14px] font-semibold text-[var(--c-ink)] transition cursor-pointer"
				>
					<svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
						<polyline points="15 18 9 12 15 6" />
					</svg>
					<span>Back</span>
				</button>
				<h1 className="text-[20px] font-bold text-[var(--c-ink)] font-heading">Settings</h1>
				<div className="w-16" />
			</header>

			<main className="flex-1 px-5 pt-4 max-w-xl w-full mx-auto space-y-6">
				{/* Appearance / Theme Section */}
				<section className="space-y-2.5">
					<div className="text-[12px] font-semibold text-[var(--c-ink-muted)] px-1">Appearance</div>
					<div className="grid grid-cols-3 gap-2">
						{CONCORD_THEMES.map((t) => {
							const selected = activeTheme === t.id
							return (
								<button
									key={t.id}
									type="button"
									onClick={() => {
										hapticTap()
										applyTheme(t.id)
										setActiveTheme(t.id)
									}}
									className={`rounded-2xl p-3 text-left transition cursor-pointer ${
										selected
											? 'bg-[var(--c-surface-3)] ring-2 ring-[var(--c-accent)]'
											: 'bg-[var(--c-chrome)] hover:bg-[var(--c-surface-2)]'
									}`}
								>
									<div className="flex items-center gap-1.5 mb-2">
										{t.swatches.map((color, idx) => (
											<span
												key={idx}
												className="w-4 h-4 rounded-full border border-[var(--c-ink)]/15"
												style={{ backgroundColor: color }}
											/>
										))}
									</div>
									<div className="text-[13px] font-bold text-[var(--c-ink)] leading-tight">{t.label}</div>
									<div className="text-[11px] text-[var(--c-ink-muted)] mt-0.5 leading-snug">{t.description}</div>
								</button>
							)
						})}
					</div>
				</section>

				{/* Account Section */}
				<section className="space-y-2.5">
					<div className="text-[12px] font-semibold text-[var(--c-ink-muted)] px-1">Account</div>
					{session ? (
						<div className="rounded-3xl bg-[var(--c-chrome)] p-4 space-y-3">
							<div className="flex items-center gap-3.5">
								{session.user.avatar_url ? (
									<img
										src={session.user.avatar_url}
										alt={session.user.display_name}
										className="w-12 h-12 rounded-full object-cover shrink-0"
									/>
								) : (
									<div className="w-12 h-12 rounded-full bg-[var(--c-surface-2)] flex items-center justify-center text-[16px] font-bold text-[var(--c-accent)] shrink-0">
										{session.user.display_name?.[0] || session.user.username?.[0]}
									</div>
								)}
								<div className="min-w-0 flex-1">
									<div className="text-[16px] font-bold text-[var(--c-ink)] truncate">
										{session.user.display_name}
									</div>
									<div className="text-[13px] text-[var(--c-ink-muted)] truncate">@{session.user.username}</div>
								</div>
							</div>

							<div className="flex flex-wrap items-center gap-2 pt-1">
								<a
									href="https://id.dexx.systems/profile"
									target="_blank"
									rel="noopener noreferrer"
									className="flex-1 text-center py-2.5 px-4 rounded-2xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[14px] font-semibold text-[var(--c-ink)] transition"
								>
									Manage Concord ID
								</a>
								<button
									type="button"
									onClick={() => {
										hapticTap()
										clearSession()
										setSession(null)
										appToast.success('Signed out')
										navigate('/')
									}}
									className="py-2.5 px-4 rounded-2xl bg-[var(--c-surface-2)] hover:bg-red-500/20 text-[14px] font-semibold text-red-400 transition cursor-pointer"
								>
									Sign out
								</button>
							</div>
						</div>
					) : (
						<div className="space-y-2.5">
							<button
								type="button"
								onClick={() => {
									hapticTap()
									startSignIn()
								}}
								className="w-full py-3.5 px-5 rounded-full bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] text-[15px] font-bold transition cursor-pointer"
							>
								{isTauri() ? 'Sign in with Concord ID' : 'Create Concord ID'}
							</button>
							{!isTauri() && (
								<a
									href={CONCORD_CONFIG.downloadUrl}
									target="_blank"
									rel="noopener noreferrer"
									className="block w-full text-center py-2.5 px-4 rounded-full bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[13px] font-semibold text-[var(--c-ink-body)] transition"
								>
									Download Native App
								</a>
							)}
						</div>
					)}
				</section>

				{/* Realms View Mode */}
				<section className="space-y-2.5">
					<div className="text-[12px] font-semibold text-[var(--c-ink-muted)] px-1">Default Realms Layout</div>
					<div className="grid grid-cols-3 gap-2 rounded-2xl bg-[var(--c-chrome)] p-1.5">
						{(
							[
								{ id: 'grid-visual', label: 'Orbs' },
								{ id: 'grid-titled', label: 'Cards' },
								{ id: 'list', label: 'List' },
							] as { id: RoomViewMode; label: string }[]
						).map((opt) => (
							<button
								key={opt.id}
								type="button"
								onClick={() => handleChangeViewMode(opt.id)}
								className={`py-2.5 rounded-xl text-[14px] font-semibold transition cursor-pointer ${
									viewMode === opt.id
										? 'bg-[var(--c-accent)] text-[var(--c-bg)]'
										: 'text-[var(--c-ink-muted)] hover:text-[var(--c-ink)]'
								}`}
							>
								{opt.label}
							</button>
						))}
					</div>
				</section>

				{/* System Notifications */}
				<section className="space-y-2.5">
					<div className="text-[12px] font-semibold text-[var(--c-ink-muted)] px-1">Notifications</div>
					<div className="rounded-3xl bg-[var(--c-chrome)] p-4 space-y-3">
						<div className="flex items-center justify-between gap-3">
							<div>
								<div className="text-[15px] font-semibold text-[var(--c-ink)]">System notifications</div>
								<div className="text-[13px] text-[var(--c-ink-muted)]">
									Alert when messages arrive in the background
								</div>
							</div>
							<button
								type="button"
								onClick={() => void handleToggleNotifications()}
								className={`px-4 py-2 rounded-full text-[13px] font-bold transition cursor-pointer shrink-0 ${
									notifEnabled && notifGranted
										? 'bg-[var(--c-accent)] text-[var(--c-bg)]'
										: 'bg-[var(--c-surface-2)] text-[var(--c-ink)] hover:bg-[var(--c-surface-3)]'
								}`}
							>
								{notifEnabled && notifGranted ? 'On' : 'Enable'}
							</button>
						</div>

						{notifEnabled && notifGranted && (
							<button
								type="button"
								onClick={async () => {
									hapticTap()
									const ok = await sendSystemNotification({
										title: 'Concord',
										body: 'System notifications are active.',
										force: true,
									})
									if (ok) appToast.success('Test notification sent')
								}}
								className="w-full py-2.5 rounded-2xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[13px] font-semibold text-[var(--c-ink-body)] transition cursor-pointer"
							>
								Send test notification
							</button>
						)}
					</div>
				</section>

				{/* App Version */}
				<section className="space-y-2.5">
					<div className="text-[12px] font-semibold text-[var(--c-ink-muted)] px-1">About</div>
					<div className="rounded-3xl bg-[var(--c-chrome)] px-4 py-3.5 flex items-center justify-between text-[15px]">
						<span className="font-semibold text-[var(--c-ink)]">Version</span>
						<span className="text-[14px] text-[var(--c-ink-muted)]">Concord {tauriConfig.version}</span>
					</div>
				</section>

				{/* Log Out */}
				{session && (
					<section className="pt-2">
						<button
							type="button"
							onClick={() => {
								hapticTap()
								clearWorkspaceSnapshot(session.user.id)
								clearSession()
								setSession(null)
								appToast.success('Logged out')
								navigate('/')
							}}
							className="w-full py-3.5 rounded-3xl bg-[var(--c-coffee)] hover:bg-[var(--c-coffee-hover)] text-red-300 text-[15px] font-semibold transition cursor-pointer"
						>
							Log out
						</button>
					</section>
				)}
			</main>
		</div>
	)
}
