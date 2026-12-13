import { useEffect, useState } from 'react'
import { clearOAuthArtifacts, completeSignIn } from '../../../lib/auth'
import { CONCORD_CONFIG, isTauri } from '../../../lib/config'
import { hapticTap } from '../../../lib/haptics'
import { Button } from '../../components/reuse'

export const metadata = { title: 'Concord ID — Concord' }

export default function AuthCallbackPage() {
	const nativeApp = isTauri()
	const [error, setError] = useState<string | null>(null)

	useEffect(() => {
		if (!nativeApp) {
			clearOAuthArtifacts()
			return
		}

		completeSignIn(window.location.href)
			.then(() => {
				window.location.href = '/'
			})
			.catch((err) => {
				setError(err instanceof Error ? err.message : 'Sign-in failed')
			})
	}, [nativeApp])

	if (!nativeApp) {
		return (
			<main className="h-[100dvh] w-full bg-[var(--c-bg)] text-[var(--c-ink)] flex flex-col items-center justify-center px-6 select-none">
				<div className="w-full max-w-sm rounded-3xl bg-[var(--c-coffee)] p-7 flex flex-col items-center text-center space-y-6">
					<svg className="w-14 h-14 text-[var(--c-accent)]" viewBox="0 0 100 100" fill="none" aria-label="Concord">
						<g transform="translate(10 0)">
							<path d="M 68 22 A 38 38 0 1 0 68 78" stroke="currentColor" strokeWidth="12" strokeLinecap="round" />
							<circle cx="50" cy="50" r="16" stroke="currentColor" strokeWidth="10" />
						</g>
					</svg>

					<div className="space-y-2.5">
						<h1 className="text-[24px] font-bold tracking-tight text-[var(--c-ink)] font-heading leading-tight">
							Your Concord ID is ready
						</h1>
						<p className="text-[14px] text-[var(--c-ink-muted)] leading-relaxed">
							Concord&apos;s encrypted chats run exclusively in the native desktop and mobile apps. Download Concord to sign in with your new ID.
						</p>
					</div>

					<div className="w-full space-y-2.5 pt-1">
						<a
							href={CONCORD_CONFIG.downloadUrl}
							target="_blank"
							rel="noopener noreferrer"
							onClick={() => hapticTap()}
							className="w-full py-3.5 px-6 rounded-full bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] text-[15px] font-bold transition inline-flex items-center justify-center"
						>
							Download Concord
						</a>
						<Button
							variant="secondary"
							onClick={() => {
								hapticTap()
								window.location.href = '/?demo=1'
							}}
							className="w-full py-3.5 px-6 rounded-full text-[14px] text-[var(--c-ink-body)]"
						>
							Explore Demo Workspace
						</Button>
					</div>
				</div>
			</main>
		)
	}

	return (
		<main className="h-[100dvh] w-full bg-[var(--c-bg)] text-[var(--c-ink)] flex items-center justify-center p-6 select-none">
			<div className="max-w-sm w-full rounded-3xl bg-[var(--c-coffee)] p-6 text-center space-y-3">
				<h1 className="text-[18px] font-bold text-[var(--c-ink)] font-heading">Concord ID</h1>
				{error ? (
					<p className="text-[14px] text-red-300">{error}</p>
				) : (
					<p className="text-[14px] text-[var(--c-ink-muted)]">Completing sign-in…</p>
				)}
			</div>
		</main>
	)
}
