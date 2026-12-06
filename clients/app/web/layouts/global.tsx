import type { PropsWithChildren } from 'react'
import { ConcordToastProvider } from '../components/ToastProvider'

export default function GlobalLayout({ children }: PropsWithChildren) {
	return (
		<ConcordToastProvider>
			<div className="min-h-screen w-full bg-[#050a08] text-[#e5ebcd]">{children}</div>
		</ConcordToastProvider>
	)
}
