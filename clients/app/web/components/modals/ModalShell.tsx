import type { ReactNode } from 'react'
import { BottomSheet } from '../reuse'

export interface ModalShellProps {
	eyebrow?: string
	title: string
	subtitle?: string
	maxWidthClass?: string
	onClose: () => void
	children: ReactNode
}

export function ModalShell({
	title,
	maxWidthClass = 'sm:max-w-lg',
	onClose,
	children,
}: ModalShellProps) {
	return (
		<div data-no-pane-swipe="true" role="dialog" aria-modal="true">
			<BottomSheet
				onClose={onClose}
				heightClassName="max-h-[90dvh]"
				maxWidthClassName={maxWidthClass}
			>
				<div className="overflow-y-auto no-scrollbar">
					<div className="px-5 pt-2 pb-4 text-center">
						<h2 className="text-[22px] font-bold text-[var(--c-ink)] tracking-tight font-heading">
							{title}
						</h2>
					</div>
					<div className="px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-1">
						{children}
					</div>
				</div>
			</BottomSheet>
		</div>
	)
}
