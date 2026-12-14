import { useEffect, useMemo, useState, type RefObject } from 'react'
import { extractEmojiTrigger, searchEmojis, type EmojiEntry } from '../../../lib/emoji'
import { hapticTap } from '../../../lib/haptics'
import { NotoEmoji } from '../EmojiText'

interface UseEmojiSuggestParams {
	draft: string
	disabled: boolean
	onDraftChange: (value: string) => void
	inputRef: RefObject<HTMLTextAreaElement | null>
}

export function useEmojiSuggest({ draft, disabled, onDraftChange, inputRef }: UseEmojiSuggestParams) {
	const [cursorPos, setCursorPos] = useState(0)
	const [activeEmojiIdx, setActiveEmojiIdx] = useState(0)
	const [dismissedTriggerKey, setDismissedTriggerKey] = useState<string | null>(null)

	const emojiTrigger = useMemo(() => {
		if (disabled) return null
		return extractEmojiTrigger(draft, cursorPos)
	}, [draft, cursorPos, disabled])

	const triggerKey = emojiTrigger ? `${emojiTrigger.start}:${emojiTrigger.query}` : null
	const emojiSuggestions = useMemo(() => {
		if (!emojiTrigger || (triggerKey && dismissedTriggerKey === triggerKey)) return []
		return searchEmojis(emojiTrigger.query, 10)
	}, [emojiTrigger, triggerKey, dismissedTriggerKey])

	useEffect(() => {
		setActiveEmojiIdx(0)
		if (!emojiTrigger) setDismissedTriggerKey(null)
	}, [triggerKey, emojiTrigger])

	const insertEmojiSuggestion = (entry: EmojiEntry) => {
		if (!emojiTrigger) return
		hapticTap()
		const before = draft.slice(0, emojiTrigger.start)
		const after = draft.slice(emojiTrigger.end)
		const spacer = after.startsWith(' ') ? '' : ' '
		const nextDraft = `${before}${entry.emoji}${spacer}${after}`
		const nextCaret = before.length + entry.emoji.length + spacer.length
		onDraftChange(nextDraft)
		setCursorPos(nextCaret)
		setDismissedTriggerKey(null)
		requestAnimationFrame(() => {
			const el = inputRef.current
			if (el) {
				el.focus()
				el.setSelectionRange(nextCaret, nextCaret)
			}
		})
	}

	const handleEmojiKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): boolean => {
		if (emojiSuggestions.length === 0) return false
		if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
			e.preventDefault()
			setActiveEmojiIdx((i) => (i + 1) % emojiSuggestions.length)
			return true
		}
		if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
			e.preventDefault()
			setActiveEmojiIdx((i) => (i - 1 + emojiSuggestions.length) % emojiSuggestions.length)
			return true
		}
		if (e.key === 'Tab' || e.key === 'Enter') {
			e.preventDefault()
			const pick = emojiSuggestions[activeEmojiIdx] || emojiSuggestions[0]
			if (pick) insertEmojiSuggestion(pick)
			return true
		}
		if (e.key === 'Escape') {
			e.preventDefault()
			if (triggerKey) setDismissedTriggerKey(triggerKey)
			return true
		}
		return false
	}

	return {
		emojiTrigger,
		emojiSuggestions,
		activeEmojiIdx,
		setCursorPos,
		insertEmojiSuggestion,
		handleEmojiKeyDown,
	}
}

interface EmojiSuggestBarProps {
	suggestions: EmojiEntry[]
	activeIdx: number
	hasSlash: boolean
	onSelect: (entry: EmojiEntry) => void
}

export function EmojiSuggestBar({
	suggestions,
	activeIdx,
	hasSlash,
	onSelect,
}: EmojiSuggestBarProps) {
	if (suggestions.length === 0) return null

	return (
		<div
			role="listbox"
			aria-label="Emoji suggestions"
			className="pointer-events-auto mx-2.5 mb-1.5 rounded-2xl bg-[var(--c-chrome)]/95 backdrop-blur-md px-2 py-2 shadow-2xl"
		>
			<div className="max-w-2xl mx-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar">
				{suggestions.map((entry, idx) => {
					const active = idx === activeIdx
					return (
						<button
							key={entry.shortcode}
							type="button"
							role="option"
							aria-selected={active}
							onMouseDown={(e) => {
								e.preventDefault()
								onSelect(entry)
							}}
							className={`shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-xl transition-colors cursor-pointer ${
								active
									? 'bg-[var(--c-surface-2)] text-[var(--c-ink)]'
									: 'bg-transparent text-[var(--c-accent)]/75 hover:bg-[var(--c-surface-1)] hover:text-[var(--c-ink)]'
							}`}
						>
							<NotoEmoji emoji={entry.emoji} size={24} animated={active} />
							<span className="text-[13px] font-medium whitespace-nowrap">
								{hasSlash ? `:/${entry.shortcode}` : `:${entry.shortcode}`}
							</span>
						</button>
					)
				})}
			</div>
		</div>
	)
}
