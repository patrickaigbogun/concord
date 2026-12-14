export function UploadCloudIcon({ className = 'w-5 h-5' }: { className?: string }) {
	return (
		<svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M12 16V8" />
			<path d="M8.5 11.5L12 8l3.5 3.5" />
			<path d="M20 16.5A4.5 4.5 0 0017.5 8h-1.2A6 6 0 104 14.2" />
		</svg>
	)
}

export function LockIcon({ className = 'w-4 h-4' }: { className?: string }) {
	return (
		<svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<rect x="4" y="11" width="16" height="10" rx="2.5" />
			<path d="M8 11V7a4 4 0 018 0v4" />
		</svg>
	)
}

export function LayersIcon({ className = 'w-4 h-4' }: { className?: string }) {
	return (
		<svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M12 3l9 4.5-9 4.5-9-4.5L12 3z" />
			<path d="M3 12l9 4.5 9-4.5" />
			<path d="M3 16.5L12 21l9-4.5" />
		</svg>
	)
}

export function GlobeIcon({ className = 'w-4 h-4' }: { className?: string }) {
	return (
		<svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<circle cx="12" cy="12" r="9" />
			<path d="M3.6 9h16.8" />
			<path d="M3.6 15h16.8" />
			<path d="M12 3a13.5 13.5 0 010 18" />
			<path d="M12 3a13.5 13.5 0 000 18" />
		</svg>
	)
}

export function SparklesIcon({ className = 'w-5 h-5' }: { className?: string }) {
	return (
		<svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
			<path d="M19 16l.9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16z" />
		</svg>
	)
}

export function MaskIcon({ className = 'w-4 h-4' }: { className?: string }) {
	return (
		<svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M4 9c0-2 3.5-3.5 8-3.5s8 1.5 8 3.5v2.5c0 4-3.5 7-8 7s-8-3-8-7V9z" />
			<circle cx="9.2" cy="11.5" r="1.2" />
			<circle cx="14.8" cy="11.5" r="1.2" />
		</svg>
	)
}

export function CheckIcon({ className = 'w-3.5 h-3.5' }: { className?: string }) {
	return (
		<svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M5 12.5l4.5 4.5L19 7.5" />
		</svg>
	)
}

export function SpinnerIcon({ className = 'w-4 h-4' }: { className?: string }) {
	return (
		<svg className={`${className} animate-spin`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
			<circle className="opacity-25" cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.2" />
			<path className="opacity-90" d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
		</svg>
	)
}
