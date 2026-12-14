import { Link, useHead } from '@dex/router/client'
import { Button } from './components/reuse/Button'

interface ErrorPageProps {
	error: unknown
	reset?: () => void
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
	useHead({ title: 'Something went wrong — Concord' })

	const message =
		error instanceof Error && error.message
			? error.message
			: 'An unexpected error interrupted this view.'

	return (
		<main
			role="alert"
			className="min-h-screen w-full bg-[var(--c-bg)] text-[var(--c-ink-body)] flex items-center justify-center p-6"
		>
			<div className="w-full max-w-md rounded-3xl bg-[var(--c-chrome)] p-8 text-center shadow-[0_20px_56px_rgba(0,0,0,0.55)] space-y-5">
				<div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--c-surface-2)] text-[var(--c-accent)] flex items-center justify-center">
					<svg
						className="w-6 h-6"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.7"
						strokeLinecap="round"
						strokeLinejoin="round"
						aria-hidden="true"
					>
						<circle cx="12" cy="12" r="9" />
						<path d="M12 8v4.5" />
						<path d="M12 16.25h.01" />
					</svg>
				</div>

				<div className="space-y-2">
					<p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--c-ink-dim)]">
						Application Error
					</p>
					<h1 className="text-2xl font-bold tracking-tight text-[var(--c-ink)] font-editorial">
						Something went wrong
					</h1>
					<p className="text-sm text-[var(--c-ink-muted)] leading-relaxed break-words">
						{message}
					</p>
				</div>

				<div className="flex items-center justify-center gap-2.5 pt-1">
					{reset && (
						<Button variant="primary" onClick={reset} className="rounded-full px-5">
							Try again
						</Button>
					)}
					<Link
						to="/"
						className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[14px] font-semibold text-[var(--c-ink)] transition"
					>
						Return home
					</Link>
				</div>
			</div>
		</main>
	)
}
