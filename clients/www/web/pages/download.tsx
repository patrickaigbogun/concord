import React, { useEffect, useState } from 'react'
import appTauriConfig from '../../../app/src-tauri/tauri.conf.json'
import { LiquidLens } from '../components/LiquidLens'
import { MobileBottomBar } from '../components/MobileBottomBar'

export const metadata = {
	title: 'Download Concord',
	description: 'Get Concord on Android, Mac, Windows, Linux, or your iPhone Home Screen.',
}

type PlatformId = 'android' | 'macos' | 'windows' | 'linux' | 'ios'

interface ArchOption {
	id: string
	label: string
	detail: string
	available: boolean
	downloadUrl?: string
}

interface PlatformFamily {
	id: PlatformId
	name: string
	devicePhrase: string
	summary: string
	isWebHomeScreen?: boolean
	architectures: ArchOption[]
}

const APP_VERSION = appTauriConfig.version
const RELEASE_BASE = `https://github.com/patrickaigbogun/concord/releases/download/v${APP_VERSION}`

const PLATFORMS: PlatformFamily[] = [
	{
		id: 'android',
		name: 'Android',
		devicePhrase: 'your Android device',
		summary: 'Fast, lightweight messaging built for your phone.',
		architectures: [
			{
				id: 'android-arm64',
				label: 'Android 64-bit',
				detail: 'For almost all modern Android phones',
				available: true,
				downloadUrl: `${RELEASE_BASE}/concord-${APP_VERSION}-android-arm64.apk`,
			},
			{
				id: 'android-arm32',
				label: 'Android 32-bit',
				detail: 'For older Android phones',
				available: true,
				downloadUrl: `${RELEASE_BASE}/concord-${APP_VERSION}-android-armv7.apk`,
			},
		],
	},
	{
		id: 'macos',
		name: 'Mac',
		devicePhrase: 'your Mac',
		summary: 'A calm desktop app built for long conversations and reading.',
		architectures: [
			{
				id: 'mac-apple-silicon',
				label: 'Apple Silicon',
				detail: 'For Macs with M1, M2, M3, or M4 chips',
				available: true,
				downloadUrl: `${RELEASE_BASE}/concord-${APP_VERSION}-macos-arm64.dmg`,
			},
			{
				id: 'mac-intel',
				label: 'Intel Mac',
				detail: 'For older Intel-based Macs',
				available: true,
				downloadUrl: `${RELEASE_BASE}/concord-${APP_VERSION}-macos-x64.dmg`,
			},
		],
	},
	{
		id: 'windows',
		name: 'Windows',
		devicePhrase: 'your Windows PC',
		summary: 'Clean desktop messaging that stays light on your computer.',
		architectures: [
			{
				id: 'win-x64',
				label: 'Windows 64-bit',
				detail: 'For standard Windows 10 and 11 PCs',
				available: true,
				downloadUrl: `${RELEASE_BASE}/concord-${APP_VERSION}-windows-x64-setup.exe`,
			},
			{
				id: 'win-arm64',
				label: 'Windows ARM',
				detail: 'For Copilot+ and ARM-powered laptops',
				available: false,
			},
		],
	},
	{
		id: 'linux',
		name: 'Linux',
		devicePhrase: 'your Linux computer',
		summary: 'Ready for modern Linux desktops without extra setup.',
		architectures: [
			{
				id: 'linux-x64-appimage',
				label: 'Linux 64-bit AppImage',
				detail: 'Works across most Linux distributions',
				available: true,
				downloadUrl: `${RELEASE_BASE}/concord-${APP_VERSION}-linux-x64.AppImage`,
			},
			{
				id: 'linux-x64-deb',
				label: 'Debian & Ubuntu',
				detail: 'Direct installer package for 64-bit systems',
				available: true,
				downloadUrl: `${RELEASE_BASE}/concord-${APP_VERSION}-linux-x64.deb`,
			},
			{
				id: 'linux-arm64',
				label: 'Linux ARM64',
				detail: 'For ARM-based Linux devices',
				available: false,
			},
		],
	},
	{
		id: 'ios',
		name: 'iPhone',
		devicePhrase: 'your iPhone',
		summary: 'Add Concord straight to your Home Screen and use it like an app.',
		isWebHomeScreen: true,
		architectures: [
			{
				id: 'ios-homescreen',
				label: 'Add to Home Screen',
				detail: 'Opens Concord in full screen from your iPhone Home Screen',
				available: true,
			},
		],
	},
]

function detectPlatform(): PlatformId {
	if (typeof navigator === 'undefined') return 'android'
	const uaData = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData
	const hint = (uaData?.platform || navigator.platform || '').toLowerCase()
	const ua = (navigator.userAgent || '').toLowerCase()

	if (/android/.test(ua) || /android/.test(hint)) return 'android'
	if (/iphone|ipad|ipod/.test(ua) || (/mac/.test(hint) && navigator.maxTouchPoints > 1)) return 'ios'
	if (/mac/.test(hint) || /macintosh|mac os x/.test(ua)) return 'macos'
	if (/win/.test(hint) || /windows/.test(ua)) return 'windows'
	if (/linux/.test(hint) || /linux/.test(ua)) return 'linux'
	return 'android'
}

function PlatformIcon({ id, className = 'w-5 h-5' }: { id: PlatformId; className?: string }) {
	switch (id) {
		case 'android':
			return (
				<svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
					<rect x="6" y="2.5" width="12" height="19" rx="2.5" />
					<line x1="10" y1="18" x2="14" y2="18" />
				</svg>
			)
		case 'ios':
			return (
				<svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
					<rect x="6" y="2.5" width="12" height="19" rx="3" />
					<line x1="10" y1="18.5" x2="14" y2="18.5" />
				</svg>
			)
		case 'macos':
			return (
				<svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
					<rect x="3" y="4" width="18" height="12" rx="2" />
					<path d="M2 20h20" />
				</svg>
			)
		case 'windows':
			return (
				<svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
					<rect x="3" y="3" width="8" height="8" rx="1" />
					<rect x="13" y="3" width="8" height="8" rx="1" />
					<rect x="3" y="13" width="8" height="8" rx="1" />
					<rect x="13" y="13" width="8" height="8" rx="1" />
				</svg>
			)
		case 'linux':
			return (
				<svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
					<rect x="3" y="4" width="18" height="14" rx="2" />
					<polyline points="8 10 10.5 12 8 14" />
					<line x1="12.5" y1="14" x2="16" y2="14" />
				</svg>
			)
	}
}

function DownloadIcon({ className = 'w-4 h-4' }: { className?: string }) {
	return (
		<svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
			<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
			<polyline points="7 10 12 15 17 10" />
			<line x1="12" y1="15" x2="12" y2="3" />
		</svg>
	)
}

function ShareHomeIcon({ className = 'w-4 h-4' }: { className?: string }) {
	return (
		<svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
			<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
			<polyline points="16 6 12 2 8 6" />
			<line x1="12" y1="2" x2="12" y2="15" />
		</svg>
	)
}

export default function DownloadPage() {
	const [detectedId, setDetectedId] = useState<PlatformId>('android')
	const [selectedPlatformId, setSelectedPlatformId] = useState<PlatformId>('android')
	const [selectedArchId, setSelectedArchId] = useState<string>('android-arm64')
	const [showIosGuide, setShowIosGuide] = useState(false)

	useEffect(() => {
		const os = detectPlatform()
		setDetectedId(os)
		setSelectedPlatformId(os)
		const match = PLATFORMS.find((p) => p.id === os)
		if (match?.architectures[0]) {
			setSelectedArchId(match.architectures[0].id)
		}
	}, [])

	const detectedPlatform = PLATFORMS.find((p) => p.id === detectedId) || PLATFORMS[0]
	const detectedPrimaryArch = detectedPlatform.architectures[0]

	const chosenPlatform = PLATFORMS.find((p) => p.id === selectedPlatformId) || PLATFORMS[0]
	const chosenArch =
		chosenPlatform.architectures.find((a) => a.id === selectedArchId) ||
		chosenPlatform.architectures[0]

	const handleSelectPlatform = (id: PlatformId) => {
		setSelectedPlatformId(id)
		const next = PLATFORMS.find((p) => p.id === id)
		if (next?.architectures[0]) {
			setSelectedArchId(next.architectures[0].id)
		}
		if (id !== 'ios') setShowIosGuide(false)
	}

	const handleAddToHomeScreen = async () => {
		setShowIosGuide(true)
		if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
			try {
				await navigator.share({
					title: 'Concord',
					text: 'Add Concord to your Home Screen',
					url: 'https://concord.dexx.systems/app',
				})
			} catch {
				// User dismissed share sheet; keep instructions visible
			}
		}
	}

	return (
		<div className="min-h-screen w-full bg-black text-white selection:bg-white selection:text-black">
			{/* Desktop Navigation */}
			<header className="hidden md:block fixed top-4 sm:top-6 left-0 right-0 z-50 pointer-events-none px-4 sm:px-8 lg:px-12">
				<div className="max-w-[1400px] mx-auto flex items-center justify-between gap-4">
					<LiquidLens className="rounded-full px-5 py-2.5 sm:px-6 sm:py-3 pointer-events-auto">
						<a href="/" className="flex items-center gap-3 hover:opacity-90 transition-opacity">
							<svg className="w-7 h-7 text-[#cedb9c]" viewBox="0 0 100 100" fill="none">
								<g transform="translate(10 0)">
									<path d="M 68 22 A 38 38 0 1 0 68 78" stroke="currentColor" strokeWidth="12" strokeLinecap="round" />
									<circle cx="50" cy="50" r="16" stroke="currentColor" strokeWidth="10" />
								</g>
							</svg>
							<span className="font-bold tracking-tight text-lg sm:text-xl text-white font-heading">Concord</span>
						</a>
					</LiquidLens>

					<LiquidLens className="hidden md:flex rounded-full px-8 py-3 pointer-events-auto">
						<nav className="flex items-center gap-8 text-sm sm:text-base text-neutral-300 font-semibold">
							<a href="/#features" className="hover:text-white transition-colors">Chat &amp; Posts</a>
							<a href="/#spaces" className="hover:text-white transition-colors">Spaces &amp; Realms</a>
							<a href="/download" className="text-white transition-colors">Download</a>
						</nav>
					</LiquidLens>

					<LiquidLens className="hidden md:flex rounded-full p-1.5 sm:p-2 items-center gap-2 pointer-events-auto">
						<a
							href="/app"
							className="px-5 sm:px-6 py-2 sm:py-2.5 text-sm font-bold rounded-full bg-white text-black hover:bg-neutral-200 transition-colors"
						>
							Open Web App
						</a>
					</LiquidLens>
				</div>
			</header>

			{/* Primary Hero — Direct Download for Current Device */}
			<section className="w-full px-6 sm:px-10 lg:px-16 pt-12 md:pt-40 pb-20">
				<div className="max-w-3xl mx-auto">
					{/* Mobile Brand Bar */}
					<div className="flex md:hidden items-center justify-between mb-12">
						<a href="/" className="flex items-center gap-2.5">
							<svg className="w-7 h-7 text-[#cedb9c]" viewBox="0 0 100 100" fill="none">
								<g transform="translate(10 0)">
									<path d="M 68 22 A 38 38 0 1 0 68 78" stroke="currentColor" strokeWidth="12" strokeLinecap="round" />
									<circle cx="50" cy="50" r="16" stroke="currentColor" strokeWidth="10" />
								</g>
							</svg>
							<span className="font-bold tracking-tight text-lg text-white font-heading">Concord</span>
						</a>
						<a
							href="/app"
							className="px-4 py-2 rounded-full bg-white text-black font-bold text-xs"
						>
							Open App
						</a>
					</div>

					<div className="space-y-6">
						<h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.08] font-heading">
							{detectedPlatform.isWebHomeScreen
								? 'Add Concord to your iPhone.'
								: `Download Concord for ${detectedPlatform.devicePhrase}.`}
						</h1>

						<p className="text-lg sm:text-xl text-neutral-400 leading-relaxed max-w-2xl">
							Keep your conversations, voice notes, and shared reading together in one calm place.
						</p>
						<p className="text-sm font-medium text-neutral-500">Version {APP_VERSION}</p>

						<div className="flex flex-wrap items-center gap-3 pt-2">
							{detectedPlatform.isWebHomeScreen ? (
								<button
									type="button"
									onClick={() => void handleAddToHomeScreen()}
									className="inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-full bg-white text-black font-bold text-base hover:bg-neutral-200 transition-colors cursor-pointer"
								>
									<ShareHomeIcon className="w-4 h-4" />
									<span>Add to Home Screen</span>
								</button>
							) : detectedPrimaryArch?.available && detectedPrimaryArch.downloadUrl ? (
								<a
									href={detectedPrimaryArch.downloadUrl}
									className="inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-full bg-white text-black font-bold text-base hover:bg-neutral-200 transition-colors"
								>
									<DownloadIcon className="w-4 h-4" />
									<span>Download for {detectedPlatform.name}</span>
								</a>
							) : (
								<a
									href="/app"
									className="inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-full bg-white text-black font-bold text-base hover:bg-neutral-200 transition-colors"
								>
									<span>Use Concord on the Web</span>
								</a>
							)}

							<a
								href="/app"
								className="inline-flex items-center justify-center px-7 py-4 rounded-full bg-[#141414] hover:bg-[#1e1e1e] text-white font-semibold text-base transition-colors"
							>
								Open Web App
							</a>
						</div>

						{showIosGuide && detectedPlatform.isWebHomeScreen && (
							<div className="mt-4 rounded-2xl bg-[#111111] p-5 space-y-2 text-sm text-neutral-300">
								<div className="font-semibold text-white">How to add Concord to your Home Screen</div>
								<p>Open Concord in Safari, tap the Share button, then choose Add to Home Screen.</p>
								<a href="/app" className="inline-block pt-1 font-semibold text-[#cedb9c] hover:underline">
									Open Concord in Safari
								</a>
							</div>
						)}
					</div>
				</div>
			</section>

			{/* Device & Architecture Selector */}
			<section className="w-full px-6 sm:px-10 lg:px-16 py-16">
				<div className="max-w-3xl mx-auto space-y-8">
					<div className="space-y-2">
						<h2 className="text-2xl sm:text-3xl font-bold text-white font-heading tracking-tight">
							Not downloading for this device?
						</h2>
						<p className="text-base text-neutral-400">
							Choose the device you are downloading for below.
						</p>
					</div>

					{/* Device Radio Cards */}
					<div role="radiogroup" aria-label="Choose device" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
						{PLATFORMS.map((platform) => {
							const checked = selectedPlatformId === platform.id
							return (
								<button
									key={platform.id}
									type="button"
									role="radio"
									aria-checked={checked}
									onClick={() => handleSelectPlatform(platform.id)}
									className={`text-left rounded-2xl p-5 flex items-start gap-4 transition-colors cursor-pointer ${
										checked ? 'bg-[#1a1a1a] text-white' : 'bg-[#0e0e0e] hover:bg-[#141414] text-neutral-300'
									}`}
								>
									<span
										className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
											checked ? 'bg-[#cedb9c]' : 'bg-[#262626]'
										}`}
									>
										{checked && <span className="w-2 h-2 rounded-full bg-black" />}
									</span>

									<div className="min-w-0 flex-1 space-y-1">
										<div className="flex items-center gap-2">
											<PlatformIcon id={platform.id} className="w-4 h-4 text-neutral-400" />
											<span className="text-base font-bold text-white">{platform.name}</span>
										</div>
										<p className="text-sm text-neutral-400 leading-snug">{platform.summary}</p>
									</div>
								</button>
							)
						})}
					</div>

					{/* Architecture Radio Options for Chosen Device */}
					<div className="rounded-2xl bg-[#0e0e0e] p-6 space-y-5">
						<div className="text-sm font-semibold text-neutral-300">
							{chosenPlatform.isWebHomeScreen
								? 'Concord on iPhone'
								: `Choose your ${chosenPlatform.name} version`}
						</div>

						{!chosenPlatform.isWebHomeScreen && (
							<div role="radiogroup" aria-label={`${chosenPlatform.name} architecture`} className="space-y-2.5">
								{chosenPlatform.architectures.map((arch) => {
									const checked = chosenArch.id === arch.id
									return (
										<button
											key={arch.id}
											type="button"
											role="radio"
											aria-checked={checked}
											onClick={() => setSelectedArchId(arch.id)}
											className={`w-full text-left rounded-xl px-4 py-3.5 flex items-center gap-3.5 transition-colors cursor-pointer ${
												checked ? 'bg-[#1a1a1a]' : 'bg-[#131313] hover:bg-[#181818]'
											}`}
										>
											<span
												className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
													checked ? 'bg-[#cedb9c]' : 'bg-[#2a2a2a]'
												}`}
											>
												{checked && <span className="w-1.5 h-1.5 rounded-full bg-black" />}
											</span>
											<div className="min-w-0 flex-1">
												<div className="text-sm font-semibold text-white">{arch.label}</div>
												<div className="text-xs text-neutral-400">{arch.detail}</div>
											</div>
											{!arch.available && (
												<span className="text-xs font-medium text-neutral-500 shrink-0">Coming soon</span>
											)}
										</button>
									)
								})}
							</div>
						)}

						<div className="pt-1 flex flex-wrap items-center gap-3">
							{chosenPlatform.isWebHomeScreen ? (
								<>
									<button
										type="button"
										onClick={() => void handleAddToHomeScreen()}
										className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-white text-black hover:bg-neutral-200 text-sm font-bold transition-colors cursor-pointer"
									>
										<ShareHomeIcon className="w-4 h-4" />
										<span>Add to Home Screen</span>
									</button>
									<a
										href="/app"
										className="inline-flex items-center justify-center px-6 py-3.5 rounded-full bg-[#1a1a1a] hover:bg-[#242424] text-white text-sm font-semibold transition-colors"
									>
										Open Web App
									</a>
								</>
							) : chosenArch.available && chosenArch.downloadUrl ? (
								<a
									href={chosenArch.downloadUrl}
									className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-white text-black hover:bg-neutral-200 text-sm font-bold transition-colors"
								>
									<DownloadIcon className="w-4 h-4" />
									<span>Download {chosenArch.label}</span>
								</a>
							) : (
								<div className="flex flex-wrap items-center gap-3">
									<span className="text-sm text-neutral-400">
										{chosenArch.label} is not available yet. You can use Concord right away in your browser.
									</span>
									<a
										href="/app"
										className="inline-flex items-center justify-center px-6 py-3 rounded-full bg-white text-black hover:bg-neutral-200 text-sm font-bold transition-colors"
									>
										Open Web App
									</a>
								</div>
							)}
						</div>

						{showIosGuide && chosenPlatform.isWebHomeScreen && (
							<div className="rounded-xl bg-[#151515] p-4 space-y-1.5 text-sm text-neutral-300">
								<div className="font-semibold text-white">On your iPhone</div>
								<p>Open Concord in Safari, tap the Share button at the bottom, and choose Add to Home Screen.</p>
							</div>
						)}
					</div>
				</div>
			</section>

			{/* Footer */}
			<footer className="w-full px-6 sm:px-10 lg:px-16 pt-16 pb-28 md:pb-8 bg-black text-white">
				<div className="max-w-3xl mx-auto text-sm text-neutral-500 flex flex-col sm:flex-row items-center justify-between gap-4">
					<div>Concord by Dexx Systems</div>
					<a href="/app" className="text-neutral-300 hover:text-white transition-colors">
						Open Web App
					</a>
				</div>
			</footer>

			<MobileBottomBar />
		</div>
	)
}
