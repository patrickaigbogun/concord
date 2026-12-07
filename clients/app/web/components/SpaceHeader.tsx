import { hapticTap } from '../../lib/haptics'
import type { Space } from '../../lib/types'

interface SpaceHeaderProps {
	space: Space
	selectionMode: boolean
	selectedCount: number
	onCancelSelection: () => void
	onDeleteSelected: () => void
	onOpenDetails: () => void
}

export function SpaceHeader({
	space,
	selectionMode,
	selectedCount,
	onCancelSelection,
	onDeleteSelected,
	onOpenDetails,
}: SpaceHeaderProps) {
	if (selectionMode) {
		return (
			<header className="relative z-20 shrink-0 pt-[max(0.7rem,env(safe-area-inset-top))] pb-2.5 px-4 flex items-center justify-between bg-[var(--c-chrome)]/95 backdrop-blur-md">
				<button
					type="button"
					onClick={onCancelSelection}
					className="text-[14px] font-semibold text-[var(--c-ink-muted)] hover:text-[var(--c-ink)] cursor-pointer"
				>
					Cancel
				</button>
				<span className="text-[15px] font-bold text-[var(--c-ink)]">{selectedCount} selected</span>
				<button
					type="button"
					onClick={onDeleteSelected}
					className="text-[14px] font-semibold text-red-400 hover:text-red-300 cursor-pointer"
				>
					Delete
				</button>
			</header>
		)
	}

	return (
		<header className="relative z-20 shrink-0 pt-[max(0.7rem,env(safe-area-inset-top))] pb-2.5 flex justify-center bg-[var(--c-bg)]">
			<button
				type="button"
				onClick={() => {
					hapticTap()
					onOpenDetails()
				}}
				className="flex flex-col items-center gap-1 group cursor-pointer focus:outline-none"
				title="Space details & persona"
			>
				<div
					className={`w-11 h-11 rounded-full bg-gradient-to-br ${space.orbGradient} flex items-center justify-center text-[15px] font-bold text-[var(--c-ink)] shadow-lg shadow-black/45 group-hover:scale-105 transition`}
				>
					{space.name[0]}
				</div>
				<div className="inline-flex items-center gap-1 px-3.5 py-0.5 rounded-full bg-[var(--c-coffee)]/90 backdrop-blur-md shadow-md shadow-black/35 group-hover:bg-[var(--c-coffee-hover)] transition max-w-[200px]">
					<span className="text-[13px] font-semibold text-[var(--c-ink)] truncate">{space.name}</span>
				</div>
			</button>
		</header>
	)
}
