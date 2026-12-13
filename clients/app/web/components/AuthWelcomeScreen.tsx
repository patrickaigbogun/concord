import { CONCORD_CONFIG, isTauri } from '../../lib/config'
import { hapticTap } from '../../lib/haptics'
import { Button } from './reuse'

interface AuthWelcomeScreenProps {
	onSignIn: () => void
	onTryDemo: () => void
}

export function AuthWelcomeScreen({ onSignIn, onTryDemo }: AuthWelcomeScreenProps) {
	const nativeApp = isTauri()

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
						{nativeApp
							? 'Sign in to open your Realms and Spaces.'
							: 'Encrypted Realms and Spaces run exclusively in the native app. Claim your @username or explore the demo.'}
					</p>
				</div>

				<div className="w-full space-y-2.5 pt-2">
					<Button
						variant="primary"
						onClick={() => {
							hapticTap()
							onSignIn()
						}}
						className="w-full py-3.5 px-6 rounded-full text-[15px]"
					>
						{nativeApp ? 'Sign in with Concord ID' : 'Create Concord ID'}
					</Button>
					<Button
						variant="secondary"
						onClick={() => {
							hapticTap()
							onTryDemo()
						}}
						className="w-full py-3.5 px-6 rounded-full text-[14px] text-[var(--c-ink-body)]"
					>
						{nativeApp ? 'Try Demo Workspace' : 'Explore Demo Workspace'}
					</Button>
				</div>

				{!nativeApp && (
					<a
						href={CONCORD_CONFIG.downloadUrl}
						target="_blank"
						rel="noopener noreferrer"
						className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--c-ink-muted)] hover:text-[var(--c-ink)] transition pt-1"
					>
						<span>Download the native app</span>
						<span aria-hidden="true">→</span>
					</a>
				)}
			</div>
		</div>
	)
}
