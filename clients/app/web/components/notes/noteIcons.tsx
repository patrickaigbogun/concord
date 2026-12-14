export function CloseIcon({ className = 'w-4 h-4' }: { className?: string }) {
	return (
		<svg
			viewBox="0 0 16 16"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.6"
			strokeLinecap="round"
			className={className}
			aria-hidden="true"
		>
			<path d="M4 4l8 8M12 4l-8 8" />
		</svg>
	)
}

export function SearchIcon({ className = 'w-4 h-4' }: { className?: string }) {
	return (
		<svg
			viewBox="0 0 16 16"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.5"
			strokeLinecap="round"
			strokeLinejoin="round"
			className={className}
			aria-hidden="true"
		>
			<circle cx="7.25" cy="7.25" r="4.75" />
			<path d="M10.75 10.75L14 14" />
		</svg>
	)
}

export function PlayIcon({ className = 'w-3.5 h-3.5' }: { className?: string }) {
	return (
		<svg viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true">
			<path d="M4.25 3.1a.75.75 0 0 1 1.13-.65l7.5 4.4a.75.75 0 0 1 0 1.3l-7.5 4.4A.75.75 0 0 1 4.25 11.9V3.1Z" />
		</svg>
	)
}

export function PauseIcon({ className = 'w-3.5 h-3.5' }: { className?: string }) {
	return (
		<svg viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true">
			<rect x="3.5" y="2.75" width="3.25" height="10.5" rx="0.9" />
			<rect x="9.25" y="2.75" width="3.25" height="10.5" rx="0.9" />
		</svg>
	)
}

export function MusicNoteIcon({ className = 'w-4 h-4' }: { className?: string }) {
	return (
		<svg
			viewBox="0 0 16 16"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.5"
			strokeLinecap="round"
			strokeLinejoin="round"
			className={className}
			aria-hidden="true"
		>
			<path d="M6.5 12.25V4.25l6-1.5v8" />
			<circle cx="4.75" cy="12.25" r="1.75" />
			<circle cx="10.75" cy="10.75" r="1.75" />
		</svg>
	)
}

export function UploadIcon({ className = 'w-5 h-5' }: { className?: string }) {
	return (
		<svg
			viewBox="0 0 20 20"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.5"
			strokeLinecap="round"
			strokeLinejoin="round"
			className={className}
			aria-hidden="true"
		>
			<path d="M10 13.5V4.5" />
			<path d="M6.5 8L10 4.5L13.5 8" />
			<path d="M4 14.5v1a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5v-1" />
		</svg>
	)
}

export function CheckIcon({ className = 'w-3.5 h-3.5' }: { className?: string }) {
	return (
		<svg
			viewBox="0 0 16 16"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.8"
			strokeLinecap="round"
			strokeLinejoin="round"
			className={className}
			aria-hidden="true"
		>
			<path d="M3.5 8.5l3 3 6-6.5" />
		</svg>
	)
}

export function TrashIcon({ className = 'w-3.5 h-3.5' }: { className?: string }) {
	return (
		<svg
			viewBox="0 0 16 16"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.5"
			strokeLinecap="round"
			strokeLinejoin="round"
			className={className}
			aria-hidden="true"
		>
			<path d="M2.75 4.5h10.5M6 4.5V3.25A.75.75 0 0 1 6.75 2.5h2.5a.75.75 0 0 1 .75.75V4.5M4.5 4.5l.65 8.1a1 1 0 0 0 1 .9h3.7a1 1 0 0 0 1-.9l.65-8.1" />
		</svg>
	)
}
