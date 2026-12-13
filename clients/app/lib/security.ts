/**
 * Disables WebRTC peer-connection constructors on globalThis so STUN/ICE
 * cannot leak local or public IP addresses.
 */
export function disableWebRTC(): void {
	if (typeof globalThis === 'undefined') return

	const targets = [
		'RTCPeerConnection',
		'webkitRTCPeerConnection',
		'mozRTCPeerConnection',
		'RTCDataChannel',
		'RTCSessionDescription',
		'RTCIceCandidate',
	] as const

	for (const key of targets) {
		if (key in globalThis) {
			try {
				Object.defineProperty(globalThis, key, {
					value: undefined,
					writable: false,
					configurable: false,
				})
			} catch {
				try {
					;(globalThis as Record<string, unknown>)[key] = undefined
				} catch {
					// Property is non-configurable in this host; ignore.
				}
			}
		}
	}
}

disableWebRTC()
