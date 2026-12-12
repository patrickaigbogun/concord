import { safeMediaUrl } from '../../../lib/url'

interface AvatarProps {
	src?: string | null
	name: string
	size?: 'sm' | 'md' | 'lg'
	className?: string
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
	sm: 'w-7 h-7 text-[12px]',
	md: 'w-9 h-9 text-[13px]',
	lg: 'w-12 h-12 text-[16px]',
}

/** Unified circular avatar with safe URL check and clean initials fallback. */
export function Avatar({ src, name, size = 'md', className = '' }: AvatarProps) {
	const safeSrc = safeMediaUrl(src)
	const dims = SIZE_CLASSES[size]

	if (safeSrc) {
		return (
			<img
				src={safeSrc}
				alt={name}
				className={`${dims} rounded-full object-cover shrink-0 ${className}`}
			/>
		)
	}

	return (
		<div
			className={`${dims} rounded-full bg-[var(--c-coffee)] text-[var(--c-ink)] flex items-center justify-center font-bold shrink-0 ${className}`}
		>
			{(name || '?')[0]?.toUpperCase()}
		</div>
	)
}
