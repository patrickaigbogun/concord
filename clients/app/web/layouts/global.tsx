import '../../lib/security'
import '../../lib/theme'
import type { PropsWithChildren } from 'react'
import { ConcordToastProvider } from '../components/ToastProvider'

export default function GlobalLayout({ children }: PropsWithChildren) {
	return (
		<ConcordToastProvider>
			<div className="min-h-screen w-full bg-[var(--c-bg)] text-[var(--c-ink-body)]">{children}</div>
		</ConcordToastProvider>
	)
}
