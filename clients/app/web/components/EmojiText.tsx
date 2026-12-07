import { memo, useEffect, useState } from 'react'
import {
	getJumboEmojis,
	getNotoAnimatedUrl,
	getNotoStaticUrl,
	tokenizeEmojiText,
} from '../../lib/emoji'

interface NotoEmojiProps {
	emoji: string
	size?: number
	animated?: boolean
	className?: string
}

/**
 * Renders a single expressive Google Noto emoji:
 * 1. Animated 60fps WebP (when `animated` is true)
 * 2. Static Google Noto Color 64px PNG (full 3,600+ Unicode coverage)
 * 3. Native system emoji fallback (offline / unmapped)
 */
export const NotoEmoji = memo(function NotoEmoji({
	emoji,
	size = 21,
	animated = false,
	className = '',
}: NotoEmojiProps) {
	const [tier, setTier] = useState<'animated' | 'static' | 'native'>(animated ? 'animated' : 'static')

	useEffect(() => {
		setTier(animated ? 'animated' : 'static')
	}, [emoji, animated])

	if (tier === 'native') {
		return (
			<span
				className={`inline-block align-middle leading-none select-text ${className}`}
				style={{ fontSize: `${Math.round(size * 0.92)}px`, lineHeight: 1 }}
			>
				{emoji}
			</span>
		)
	}

	const src = tier === 'animated' ? getNotoAnimatedUrl(emoji) : getNotoStaticUrl(emoji)

	return (
		<img
			src={src}
			alt={emoji}
			width={size}
			height={size}
			loading="lazy"
			decoding="async"
			draggable={false}
			onError={() => {
				setTier((prev) => (prev === 'animated' ? 'static' : 'native'))
			}}
			className={`inline-block align-[-0.2em] object-contain select-none ${className}`}
			style={{ width: `${size}px`, height: `${size}px` }}
		/>
	)
})

interface EmojiTextProps {
	text: string
	className?: string
	/** Allow 1–3 solo emojis to render large (48px) and animated like Telegram */
	allowJumbo?: boolean
}

export const EmojiText = memo(function EmojiText({
	text,
	className = '',
	allowJumbo = true,
}: EmojiTextProps) {
	if (!text) return null

	if (allowJumbo) {
		const jumbo = getJumboEmojis(text)
		if (jumbo) {
			return (
				<div className={`flex items-center gap-1.5 py-0.5 ${className}`} aria-label={text}>
					{jumbo.map((e, i) => (
						<NotoEmoji key={`${e}-${i}`} emoji={e} size={jumbo.length === 1 ? 52 : 42} animated />
					))}
				</div>
			)
		}
	}

	const tokens = tokenizeEmojiText(text)
	// Fast path when there are no emojis in the message
	if (tokens.length === 1 && tokens[0].type === 'text') {
		return <p className={`whitespace-pre-wrap break-words ${className}`}>{text}</p>
	}

	return (
		<p className={`whitespace-pre-wrap break-words ${className}`}>
			{tokens.map((token, idx) =>
				token.type === 'emoji' ? (
					<NotoEmoji key={`${token.value}-${idx}`} emoji={token.value} size={21} animated={false} className="mx-[1px]" />
				) : (
					<span key={idx}>{token.value}</span>
				)
			)}
		</p>
	)
})
