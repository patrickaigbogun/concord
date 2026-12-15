export type ConcordTheme = 'pine' | 'parchment' | 'obsidian'

export interface ThemeOption {
	id: ConcordTheme
	label: string
	description: string
	swatches: [string, string, string]
}

export const CONCORD_THEMES: ThemeOption[] = [
	{
		id: 'pine',
		label: 'Deep Pine',
		description: 'Warm dark pine & coffee',
		swatches: ['oklch(0.145 0.014 158)', 'oklch(0.265 0.016 58)', 'oklch(0.90 0.018 82)'],
	},
	{
		id: 'parchment',
		label: 'Warm Parchment',
		description: 'Light limestone & espresso',
		swatches: ['oklch(0.955 0.010 85)', 'oklch(0.910 0.012 72)', 'oklch(0.265 0.018 158)'],
	},
	{
		id: 'obsidian',
		label: 'Obsidian',
		description: 'High-contrast pitch dark',
		swatches: ['oklch(0.105 0.008 158)', 'oklch(0.215 0.014 58)', 'oklch(0.92 0.016 82)'],
	},
]

const STORAGE_KEY = 'concord_theme_v1'

export function isValidTheme(value: unknown): value is ConcordTheme {
	return value === 'pine' || value === 'parchment' || value === 'obsidian'
}

export function getStoredTheme(): ConcordTheme {
	if (typeof window === 'undefined') return 'pine'
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY)
		if (isValidTheme(raw)) return raw
	} catch {}
	return 'pine'
}

export function applyTheme(theme: ConcordTheme): void {
	if (typeof document !== 'undefined') {
		document.documentElement.dataset.theme = theme
		document.documentElement.style.colorScheme = theme === 'parchment' ? 'light' : 'dark'
	}
	if (typeof window !== 'undefined') {
		try {
			window.localStorage.setItem(STORAGE_KEY, theme)
		} catch {}
	}
}

export function initTheme(): ConcordTheme {
	const theme = getStoredTheme()
	applyTheme(theme)
	return theme
}

if (typeof window !== 'undefined') {
	initTheme()
}
