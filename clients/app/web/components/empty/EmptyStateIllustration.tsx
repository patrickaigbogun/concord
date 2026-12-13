import type { ReactNode } from 'react'

export type EmptyStateVariant = 'space' | 'realms' | 'invites' | 'docs' | 'media'

export interface EmptyStateIllustrationProps {
	variant: EmptyStateVariant
	size?: number
	className?: string
}

const KEYFRAMES_CSS = `
@keyframes c-empty-pulse {
	0%, 100% { opacity: 0.16; transform: scale(0.95); }
	50% { opacity: 0.52; transform: scale(1.04); }
}
@keyframes c-empty-float {
	0%, 100% { transform: translateY(0px); }
	50% { transform: translateY(-4px); }
}
@keyframes c-empty-float-alt {
	0%, 100% { transform: translateY(0px); }
	50% { transform: translateY(3.5px); }
}
@keyframes c-empty-breathe {
	0%, 100% { transform: scale(1); opacity: 0.9; }
	50% { transform: scale(1.06); opacity: 1; }
}
@keyframes c-empty-drift-left {
	0%, 100% { transform: translate(0px, 0px) rotate(-6deg); }
	50% { transform: translate(-2.5px, -2px) rotate(-8.5deg); }
}
@keyframes c-empty-drift-right {
	0%, 100% { transform: translate(0px, 0px) rotate(6deg); }
	50% { transform: translate(2.5px, -1.5px) rotate(8.5deg); }
}
@keyframes c-empty-orbit-spin {
	0% { transform: rotate(0deg); }
	100% { transform: rotate(360deg); }
}
@keyframes c-empty-sheet-shift {
	0%, 100% { transform: translate(0px, 0px); }
	50% { transform: translate(2px, -3px); }
}
.c-empty-pulse-1 { transform-origin: 60px 60px; animation: c-empty-pulse 3.8s ease-in-out infinite; }
.c-empty-pulse-2 { transform-origin: 60px 60px; animation: c-empty-pulse 3.8s ease-in-out 1.2s infinite; }
.c-empty-float { animation: c-empty-float 4.2s ease-in-out infinite; }
.c-empty-float-slow { animation: c-empty-float 5.2s ease-in-out 0.8s infinite; }
.c-empty-float-alt { animation: c-empty-float-alt 4.6s ease-in-out 0.4s infinite; }
.c-empty-breathe { transform-origin: 60px 60px; animation: c-empty-breathe 3.6s ease-in-out infinite; }
.c-empty-drift-left { transform-origin: 60px 68px; animation: c-empty-drift-left 5s ease-in-out infinite; }
.c-empty-drift-right { transform-origin: 60px 68px; animation: c-empty-drift-right 5s ease-in-out 0.6s infinite; }
.c-empty-orbit { transform-origin: 60px 60px; animation: c-empty-orbit-spin 28s linear infinite; }
.c-empty-sheet { animation: c-empty-sheet-shift 4.4s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
	.c-empty-pulse-1, .c-empty-pulse-2, .c-empty-float, .c-empty-float-slow,
	.c-empty-float-alt, .c-empty-breathe, .c-empty-drift-left, .c-empty-drift-right,
	.c-empty-orbit, .c-empty-sheet {
		animation: none !important;
	}
}
`

export function EmptyStateIllustration({
	variant,
	size = 108,
	className = '',
}: EmptyStateIllustrationProps) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 120 120"
			fill="none"
			aria-hidden="true"
			className={`shrink-0 overflow-visible select-none ${className}`}
		>
			<style>{KEYFRAMES_CSS}</style>

			{variant === 'space' && (
				<g>
					{/* Concentric acoustic rings softly pulsing */}
					<circle
						cx="60"
						cy="60"
						r="50"
						stroke="var(--c-surface-3)"
						strokeWidth="1.25"
						strokeDasharray="4 6"
						className="c-empty-pulse-2"
					/>
					<circle
						cx="60"
						cy="60"
						r="38"
						stroke="var(--c-accent)"
						strokeOpacity="0.32"
						strokeWidth="1.5"
						className="c-empty-pulse-1"
					/>
					{/* Warm coffee backdrop disc */}
					<circle cx="60" cy="60" r="27" fill="var(--c-coffee)" />
					<circle cx="60" cy="60" r="27" stroke="var(--c-surface-3)" strokeWidth="1.2" />
					{/* Concord motif gently breathing */}
					<g className="c-empty-breathe">
						<g transform="translate(36 32) scale(0.56)">
							<path
								d="M 68 22 A 38 38 0 1 0 68 78"
								stroke="var(--c-accent)"
								strokeWidth="11"
								strokeLinecap="round"
							/>
							<circle cx="50" cy="50" r="14" stroke="var(--c-accent)" strokeWidth="9" />
						</g>
					</g>
					{/* Subtle quiet wave arcs on the sides */}
					<path
						d="M 16 49 A 46 46 0 0 0 16 71"
						stroke="var(--c-ink-muted)"
						strokeOpacity="0.35"
						strokeWidth="1.6"
						strokeLinecap="round"
						className="c-empty-pulse-1"
					/>
					<path
						d="M 104 49 A 46 46 0 0 1 104 71"
						stroke="var(--c-ink-muted)"
						strokeOpacity="0.35"
						strokeWidth="1.6"
						strokeLinecap="round"
						className="c-empty-pulse-2"
					/>
				</g>
			)}

			{variant === 'realms' && (
				<g>
					{/* Slow orbital track */}
					<g className="c-empty-orbit">
						<circle
							cx="60"
							cy="60"
							r="42"
							stroke="var(--c-surface-3)"
							strokeWidth="1.3"
							strokeDasharray="5 7"
						/>
						<circle cx="60" cy="18" r="3" fill="var(--c-accent)" fillOpacity="0.7" />
						<circle cx="98" cy="78" r="2.2" fill="var(--c-ink-muted)" fillOpacity="0.55" />
					</g>
					{/* Central anchor orb */}
					<circle cx="60" cy="60" r="21" fill="var(--c-coffee)" stroke="var(--c-surface-3)" strokeWidth="1.4" />
					<circle
						cx="60"
						cy="60"
						r="11"
						fill="var(--c-surface-2)"
						stroke="var(--c-accent)"
						strokeOpacity="0.75"
						strokeWidth="1.8"
						className="c-empty-breathe"
					/>
					{/* Floating orbital realm nodes */}
					<g className="c-empty-float">
						<circle cx="28" cy="36" r="10.5" fill="var(--c-coffee)" stroke="var(--c-surface-3)" strokeWidth="1.4" />
						<circle cx="28" cy="36" r="4" fill="var(--c-accent)" fillOpacity="0.8" />
					</g>
					<g className="c-empty-float-alt">
						<circle cx="93" cy="40" r="8.5" fill="var(--c-surface-2)" stroke="var(--c-surface-3)" strokeWidth="1.4" />
						<circle cx="93" cy="40" r="3" fill="var(--c-ink-muted)" />
					</g>
					<g className="c-empty-float-slow">
						<circle cx="34" cy="88" r="7.5" fill="var(--c-surface-2)" stroke="var(--c-surface-3)" strokeWidth="1.4" />
						<circle cx="34" cy="88" r="2.6" fill="var(--c-accent)" fillOpacity="0.65" />
					</g>
				</g>
			)}

			{variant === 'invites' && (
				<g>
					{/* Soft halo */}
					<circle
						cx="60"
						cy="60"
						r="44"
						fill="var(--c-surface-1)"
						className="c-empty-pulse-1"
					/>
					{/* Envelope body */}
					<g className="c-empty-float">
						<rect
							x="22"
							y="36"
							width="76"
							height="50"
							rx="11"
							fill="var(--c-coffee)"
							stroke="var(--c-surface-3)"
							strokeWidth="1.6"
						/>
						{/* Inner fold lines */}
						<path
							d="M 26 40 L 60 64 L 94 40"
							stroke="var(--c-surface-3)"
							strokeWidth="1.6"
							strokeLinecap="round"
							strokeLinejoin="round"
						/>
						<path
							d="M 27 81 L 48 63 M 93 81 L 72 63"
							stroke="var(--c-surface-2)"
							strokeWidth="1.4"
							strokeLinecap="round"
						/>
						{/* Breathing limestone crest seal */}
						<g className="c-empty-breathe">
							<circle cx="60" cy="62" r="10.5" fill="var(--c-accent)" />
							<circle cx="60" cy="62" r="6.5" stroke="var(--c-bg)" strokeWidth="1.8" />
							<circle cx="60" cy="62" r="2.2" fill="var(--c-bg)" />
						</g>
					</g>
				</g>
			)}

			{variant === 'docs' && (
				<g>
					{/* Back parchment sheet */}
					<rect
						x="38"
						y="22"
						width="54"
						height="68"
						rx="9"
						fill="var(--c-surface-1)"
						stroke="var(--c-surface-2)"
						strokeWidth="1.3"
						className="c-empty-float-alt"
					/>
					{/* Middle parchment sheet */}
					<rect
						x="32"
						y="27"
						width="54"
						height="68"
						rx="9"
						fill="var(--c-surface-2)"
						stroke="var(--c-surface-3)"
						strokeWidth="1.4"
						className="c-empty-sheet"
					/>
					{/* Front parchment sheet */}
					<g className="c-empty-float">
						<rect
							x="26"
							y="32"
							width="54"
							height="68"
							rx="9"
							fill="var(--c-coffee)"
							stroke="var(--c-surface-3)"
							strokeWidth="1.6"
						/>
						{/* Accent header tab */}
						<rect x="35" y="44" width="20" height="4.5" rx="2.25" fill="var(--c-accent)" />
						{/* Subtle ruled lines */}
						<rect x="35" y="56" width="36" height="3" rx="1.5" fill="var(--c-ink-muted)" fillOpacity="0.45" />
						<rect x="35" y="65" width="30" height="3" rx="1.5" fill="var(--c-ink-muted)" fillOpacity="0.35" />
						<rect x="35" y="74" width="34" height="3" rx="1.5" fill="var(--c-ink-muted)" fillOpacity="0.3" />
						<rect x="35" y="83" width="22" height="3" rx="1.5" fill="var(--c-ink-muted)" fillOpacity="0.25" />
					</g>
				</g>
			)}

			{variant === 'media' && (
				<g>
					{/* Left fanned polaroid */}
					<g className="c-empty-drift-left">
						<rect
							x="26"
							y="30"
							width="52"
							height="60"
							rx="8"
							fill="var(--c-surface-1)"
							stroke="var(--c-surface-3)"
							strokeWidth="1.4"
						/>
						<rect x="32" y="36" width="40" height="36" rx="4" fill="var(--c-surface-2)" />
					</g>
					{/* Right fanned polaroid */}
					<g className="c-empty-drift-right">
						<rect
							x="42"
							y="30"
							width="52"
							height="60"
							rx="8"
							fill="var(--c-surface-2)"
							stroke="var(--c-surface-3)"
							strokeWidth="1.4"
						/>
						<rect x="48" y="36" width="40" height="36" rx="4" fill="var(--c-coffee-deep, var(--c-bg))" />
					</g>
					{/* Front aperture polaroid */}
					<g className="c-empty-float">
						<rect
							x="34"
							y="26"
							width="52"
							height="64"
							rx="9"
							fill="var(--c-coffee)"
							stroke="var(--c-surface-3)"
							strokeWidth="1.6"
						/>
						<rect
							x="40"
							y="32"
							width="40"
							height="40"
							rx="5"
							fill="var(--c-bg)"
							stroke="var(--c-surface-2)"
							strokeWidth="1.2"
						/>
						{/* Stylized horizon + limestone sun */}
						<circle cx="51" cy="44" r="4.5" fill="var(--c-accent)" />
						<path
							d="M 42 68 L 54 55 L 63 63 L 69 57 L 78 68 Z"
							fill="var(--c-surface-3)"
						/>
						{/* Caption bar */}
						<rect x="48" y="79" width="24" height="3" rx="1.5" fill="var(--c-ink-muted)" fillOpacity="0.4" />
					</g>
				</g>
			)}
		</svg>
	)
}

export interface EmptyStateProps {
	variant: EmptyStateVariant
	title: string
	description?: string
	actions?: ReactNode
	compact?: boolean
	className?: string
}

export function EmptyState({
	variant,
	title,
	description,
	actions,
	compact = false,
	className = '',
}: EmptyStateProps) {
	return (
		<div
			className={`flex flex-col items-center justify-center text-center ${
				compact ? 'py-8 px-4 gap-3' : 'py-14 px-5 gap-4'
			} ${className}`}
		>
			<EmptyStateIllustration variant={variant} size={compact ? 84 : 108} />
			<div className={compact ? 'space-y-1 max-w-[220px]' : 'space-y-1.5 max-w-xs'}>
				<h3
					className={
						compact
							? 'text-[15px] font-semibold text-[var(--c-ink)] leading-snug'
							: 'text-[18px] font-editorial italic text-[var(--c-ink)] leading-snug'
					}
				>
					{title}
				</h3>
				{description && (
					<p
						className={
							compact
								? 'text-[12.5px] text-[var(--c-ink-muted)] leading-relaxed'
								: 'text-[14px] text-[var(--c-ink-muted)] leading-relaxed'
						}
					>
						{description}
					</p>
				)}
			</div>
			{actions && (
				<div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">{actions}</div>
			)}
		</div>
	)
}
