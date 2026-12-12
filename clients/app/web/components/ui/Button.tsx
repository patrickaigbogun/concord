import type { ButtonHTMLAttributes } from 'react'

type ButtonVariant = 'primary' | 'secondary' | 'coffee' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
	variant?: ButtonVariant
	size?: ButtonSize
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
	primary: 'bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] font-bold',
	secondary: 'bg-[var(--c-surface-2)] text-[var(--c-ink)] hover:bg-[var(--c-surface-3)] font-semibold',
	coffee: 'bg-[var(--c-coffee)] text-[var(--c-ink-body)] hover:bg-[var(--c-coffee-hover)] font-semibold',
	ghost: 'bg-transparent text-[var(--c-ink-muted)] hover:bg-[var(--c-surface-2)] hover:text-[var(--c-ink)] font-semibold',
	danger: 'bg-black/25 text-[var(--c-ink-muted)] hover:bg-red-500/20 hover:text-red-300 font-semibold',
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
	sm: 'px-3 py-1.5 rounded-xl text-[12px]',
	md: 'px-4 py-2.5 rounded-2xl text-[14px]',
}

export function Button({
	variant = 'primary',
	size = 'md',
	className = '',
	type = 'button',
	...props
}: ButtonProps) {
	return (
		<button
			type={type}
			className={`inline-flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
			{...props}
		/>
	)
}
