const NOTIF_PREF_KEY = 'concord_notifications_enabled_v1'

function isTauriRuntime(): boolean {
	return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

export function getNotificationsEnabledPref(): boolean {
	if (typeof window === 'undefined') return true
	const raw = window.localStorage.getItem(NOTIF_PREF_KEY)
	return raw === null ? true : raw === 'true'
}

export function setNotificationsEnabledPref(enabled: boolean): void {
	if (typeof window === 'undefined') return
	window.localStorage.setItem(NOTIF_PREF_KEY, enabled ? 'true' : 'false')
}

export async function isNotificationPermissionGranted(): Promise<boolean> {
	if (typeof window === 'undefined') return false
	if (isTauriRuntime()) {
		try {
			const mod = await import('@tauri-apps/plugin-notification')
			return await mod.isPermissionGranted()
		} catch {
			return false
		}
	}
	return 'Notification' in window && window.Notification.permission === 'granted'
}

export async function requestNotificationPermission(): Promise<boolean> {
	if (typeof window === 'undefined') return false
	if (isTauriRuntime()) {
		try {
			const mod = await import('@tauri-apps/plugin-notification')
			let granted = await mod.isPermissionGranted()
			if (!granted) {
				const perm = await mod.requestPermission()
				granted = perm === 'granted'
			}
			return granted
		} catch {
			return false
		}
	}
	if (!('Notification' in window)) return false
	if (window.Notification.permission === 'granted') return true
	if (window.Notification.permission === 'denied') return false
	const result = await window.Notification.requestPermission()
	return result === 'granted'
}

export async function sendSystemNotification(opts: {
	title: string
	body: string
	tag?: string
	force?: boolean
}): Promise<boolean> {
	if (typeof window === 'undefined') return false
	if (!opts.force && !getNotificationsEnabledPref()) return false

	// Only notify when the app is hidden/backgrounded or not the focused window (unless forced for a test)
	const appInBackground =
		typeof document !== 'undefined' && (document.hidden || !document.hasFocus())
	if (!opts.force && !appInBackground) return false

	if (isTauriRuntime()) {
		try {
			const mod = await import('@tauri-apps/plugin-notification')
			const granted = await mod.isPermissionGranted()
			if (!granted) return false
			const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
			mod.sendNotification({
				title: opts.title,
				body: opts.body,
				...(isAndroid ? { icon: 'ic_stat_concord' } : {}),
			})
			return true
		} catch {
			return false
		}
	}

	if ('Notification' in window && window.Notification.permission === 'granted') {
		try {
			const n = new window.Notification(opts.title, {
				body: opts.body,
				tag: opts.tag,
			})
			n.onclick = () => {
				window.focus()
				n.close()
			}
			return true
		} catch {
			return false
		}
	}
	return false
}
