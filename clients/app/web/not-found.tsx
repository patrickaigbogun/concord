import { Link, useHead } from '@dex/router/client'
import { Button } from './components/reuse/Button'

export default function NotFoundPage() {
	useHead({ title: 'Page not found — Concord' })

	return (
		<main
			role="status"
			className="min-h-screen w-full bg-[var(--c-bg)] text-[var(--c-ink-body)] flex items-center justify-center p-6"
		>
			<div className="w-full max-w-md rounded-3xl bg-[var(--c-chrome)] p-8 text-center shadow-[0_20px_56px_rgba(0,0,0,0.55)] space-y-5">
				<div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--c-surface-2)] text-[var(--c-accent)] flex items-center justify-center text-sm font-bold tracking-wider">
					404
				</div>

				<div className="space-y-2">
					<p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--c-ink-dim)]">
						Concord
					</p>
					<h1 className="text-2xl font-bold tracking-tight text-[var(--c-ink)] font-editorial">
						Page not found
					</h1>
					<p className="text-sm text-[var(--c-ink-muted)] leading-relaxed">
						The room or link you followed does not exist or has moved.
					</p>
				</div>

				<div className="flex items-center justify-center gap-2.5 pt-1">
					<Button
						variant="secondary"
						onClick={() => window.history.back()}
						className="rounded-full px-5"
					>
						Go back
					</Button>
					<Link
						to="/"
						className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-[var(--c-accent)] hover:bg-[var(--c-accent-hover)] text-[14px] font-bold text-[var(--c-bg)] transition"
					>
						Back to Concord
					</Link>
				</div>
			</div>
		</main>
	)
}
