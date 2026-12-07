import { hapticTap } from '../../lib/haptics'

interface AuthWelcomeScreenProps {
	onSignIn: () => void
	onTryDemo: () => void
}

export function AuthWelcomeScreen({ onSignIn, onTryDemo }: AuthWelcomeScreenProps) {
	return (
		<div className="h-[100dvh] w-full bg-[var(--c-bg)] text-[var(--c-ink)] flex flex-col items-center justify-center px-6 select-none">
			<div className="w-full max-w-sm flex flex-col items-center text-center space-y-6">
				<svg className="w-16 h-16 text-[var(--c-ink)]" viewBox="0 0 100 100" fill="none" aria-label="Concord">
					<g transform="translate(10 0)">
						<path d="M 68 22 A 38 38 0 1 0 68 78" stroke="currentColor" strokeWidth="12" strokeLinecap="round" />
						<circle cx="50" cy="50" r="16" stroke="currentColor" strokeWidth="10" />
					</g>
				</svg>

				<div className="space-y-2">
					<h1 className="text-[32px] font-bold tracking-tight text-[var(--c-ink)] font-heading leading-none">
						Concord
					</h1>
					<p className="text-[15px] text-[var(--c-ink-muted)] leading-relaxed">
						Sign in to open your Realms and Spaces.
					</p>
				</div>

				<div className="w-full space-y-2.5 pt-2">
					<button
						type="button"
						onClick={() => {
							hapticTap()
							onSignIn()
						}}
						className="w-full py-3.5 px-6 rounded-full bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] text-[15px] font-bold transition cursor-pointer"
					>
						Sign in with Concord ID
					</button>
					<button
						type="button"
						onClick={() => {
							hapticTap()
							onTryDemo()
						}}
						className="w-full py-3.5 px-6 rounded-full bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[var(--c-ink-body)] text-[14px] font-semibold transition cursor-pointer"
					>
						Try Demo Workspace
					</button>
				</div>
			</div>
		</div>
	)
}
