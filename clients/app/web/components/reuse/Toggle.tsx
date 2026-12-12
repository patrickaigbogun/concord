import { hapticTap } from '../../../lib/haptics'

interface ToggleProps {
	checked: boolean
	disabled?: boolean
	label: string
	description?: string
	onChange: () => void
}

/** Accessible OKLCH pill toggle row used across Realm, Space, and App settings. */
export function Toggle({ checked, disabled = false, label, description, onChange }: ToggleProps) {
	return (
		<button
			type="button"
			role="switch"
			aria-checked={checked}
			disabled={disabled}
			onClick={() => {
				hapticTap()
				onChange()
			}}
			className="w-full rounded-2xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] disabled:opacity-60 px-4 py-3.5 flex items-center justify-between gap-3 text-left transition cursor-pointer"
		>
			<div className="min-w-0">
				<div className="text-[15px] font-semibold text-[var(--c-ink)]">{label}</div>
				{description && (
					<div className="text-[12px] text-[var(--c-ink-muted)] leading-snug mt-0.5">{description}</div>
				)}
			</div>
			<span
				className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
					checked ? 'bg-[var(--c-accent)] justify-end' : 'bg-[var(--c-coffee)] justify-start'
				}`}
			>
				<span className="w-5 h-5 rounded-full bg-[var(--c-bg)]" />
			</span>
		</button>
	)
}
