import type { RefObject } from 'react'
import { getJumboEmojis } from '../../lib/emoji'
import { hapticMenu } from '../../lib/haptics'
import type { ChatMessage } from '../../lib/types'
import { safeMediaUrl } from '../../lib/url'
import { EmojiText } from './EmojiText'
import {
	DocumentMessageCard,
	ImageGroupCard,
	LinkPreviewCard,
	MediaStackCard,
	VideoMessageCard,
	VoiceNotePlayer,
	extractFirstUrl,
	type StackMediaItem,
} from './MessageMedia'

function SpeechBubbleTail({ side, color }: { side: 'left' | 'right'; color: string }) {
	if (side === 'left') {
		return (
			<svg
				className="absolute -left-[9px] bottom-0 w-[15px] h-[16px] pointer-events-none"
				viewBox="0 0 15 16"
				fill="none"
				aria-hidden="true"
			>
				<path d="M15 0V16H0.5C5.2 14.2 8.2 9.4 8.5 0H15Z" fill={color} />
			</svg>
		)
	}
	return (
		<svg
			className="absolute -right-[9px] bottom-0 w-[15px] h-[16px] pointer-events-none"
			viewBox="0 0 15 16"
			fill="none"
			aria-hidden="true"
		>
			<path d="M0 0V16H14.5C9.8 14.2 6.8 9.4 6.5 0H0Z" fill={color} />
		</svg>
	)
}

interface ChatStreamProps {
	spaceName: string
	messages: ChatMessage[]
	selectionMode: boolean
	selectedMsgIds: Set<string>
	keptMsgIds: Set<string>
	highlightedMsgId: string | null
	openTray: 'none' | 'media' | 'stickers'
	orbBarExpanded: boolean
	messagesEndRef: RefObject<HTMLDivElement | null>
	onTriggerReply: (msg: ChatMessage) => void
	onOpenContextMenu: (msg: ChatMessage, x: number, y: number) => void
	onToggleSelect: (id: string) => void
	onTouchStart: (msg: ChatMessage, e: React.TouchEvent) => void
	onTouchMove: (e: React.TouchEvent) => void
	onTouchEnd: (msg: ChatMessage, e: React.TouchEvent) => void
	onTouchCancel: () => void
	onOpenLightbox: (url: string, filename: string) => void
	onScrollToMessage: (targetId: string) => void
	showRealmEmptyActions?: boolean
	onAddMembers?: () => void
	onAddSpace?: () => void
}

export function ChatStream({
	spaceName,
	messages,
	selectionMode,
	selectedMsgIds,
	keptMsgIds,
	highlightedMsgId,
	openTray,
	orbBarExpanded,
	messagesEndRef,
	onTriggerReply,
	onOpenContextMenu,
	onToggleSelect,
	onTouchStart,
	onTouchMove,
	onTouchEnd,
	onTouchCancel,
	onOpenLightbox,
	onScrollToMessage,
	showRealmEmptyActions = false,
	onAddMembers,
	onAddSpace,
}: ChatStreamProps) {
	return (
		<div
			className={`flex-1 min-h-0 overflow-y-auto px-2.5 md:px-6 pt-3 ${
				openTray === 'none' ? (orbBarExpanded ? 'pb-52' : 'pb-28') : 'pb-4'
			}`}
		>
			<div className="max-w-2xl mx-auto flex flex-col">
				{messages.length === 0 ? (
					<div className="text-center py-20 space-y-2">
						<div className="text-[18px] font-editorial italic text-[var(--c-ink-muted)]">
							“{spaceName}” is quiet.
						</div>
						<p className="text-[14px] text-[var(--c-ink-dim)]">Write the first line below.</p>
						{(onAddMembers || (showRealmEmptyActions && onAddSpace)) && (
							<div className="pt-3 flex flex-wrap items-center justify-center gap-2.5">
								{onAddMembers && (
									<button
										type="button"
										onClick={onAddMembers}
										className="px-4 py-2 rounded-full bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] text-[13px] font-bold transition cursor-pointer"
									>
										Add Members
									</button>
								)}
								{showRealmEmptyActions && onAddSpace && (
									<button
										type="button"
										onClick={onAddSpace}
										className="px-4 py-2 rounded-full bg-[var(--c-coffee)] text-[var(--c-ink)] hover:bg-[var(--c-coffee-hover)] text-[13px] font-semibold transition cursor-pointer"
									>
										Add Space
									</button>
								)}
							</div>
						)}
					</div>
				) : (
					(() => {
						// Group consecutive caption-less image/video messages from the same sender into a fanned MediaStackCard
						type StreamEntry =
							| { kind: 'single'; msg: ChatMessage; idx: number }
							| { kind: 'stack'; msgs: ChatMessage[]; items: StackMediaItem[]; idx: number }

						const entries: StreamEntry[] = []
						const isStackable = (m: ChatMessage): StackMediaItem | null => {
							const a = m.attachment
							if (!a || m.content || m.replyTo) return null
							if (a.kind !== 'image' && a.kind !== 'video') return null
							const u = safeMediaUrl(a.url)
							if (!u) return null
							return { id: a.id || m.id, url: u, filename: a.filename, kind: a.kind }
						}

						let i = 0
						while (i < messages.length) {
							const firstItem = isStackable(messages[i])
							if (firstItem) {
								const groupMsgs: ChatMessage[] = [messages[i]]
								const groupItems: StackMediaItem[] = [firstItem]
								let j = i + 1
								while (j < messages.length) {
									const nextMsg = messages[j]
									const nextItem = isStackable(nextMsg)
									if (
										nextItem &&
										nextMsg.authorId === messages[i].authorId &&
										nextMsg.isSelf === messages[i].isSelf
									) {
										groupMsgs.push(nextMsg)
										groupItems.push(nextItem)
										j++
									} else {
										break
									}
								}
								if (groupMsgs.length >= 2) {
									entries.push({ kind: 'stack', msgs: groupMsgs, items: groupItems, idx: i })
									i = j
									continue
								}
							}
							entries.push({ kind: 'single', msg: messages[i], idx: i })
							i++
						}

						return entries.map((entry) => {
							if (entry.kind === 'stack') {
								const lastMsg = entry.msgs[entry.msgs.length - 1]
								const avatarUrl = safeMediaUrl(lastMsg.authorAvatar)
								return (
									<div
										key={`stack-${entry.msgs[0].id}`}
										id={`msg-${lastMsg.id}`}
										className={`group relative flex flex-col mt-4 ${
											lastMsg.isSelf ? 'items-end pr-2' : 'items-start'
										}`}
									>
										<div className={`flex items-end gap-2 ${lastMsg.isSelf ? 'justify-end' : 'justify-start'}`}>
											{!lastMsg.isSelf && (
												<div className="w-7 h-7 shrink-0 mb-2">
													{avatarUrl ? (
														<img
															src={avatarUrl}
															alt={lastMsg.authorName}
															className="w-7 h-7 rounded-full object-cover"
														/>
													) : (
														<div className="w-7 h-7 rounded-full bg-[var(--c-coffee)] text-[var(--c-ink-body)] flex items-center justify-center text-[12px] font-bold">
															{lastMsg.authorName?.[0]?.toUpperCase() || '?'}
														</div>
													)}
												</div>
											)}
											<MediaStackCard
												items={entry.items}
												senderLabel={lastMsg.isSelf ? 'You' : lastMsg.authorName}
												isSelf={lastMsg.isSelf}
											/>
										</div>
										<div
											className={`flex items-center gap-2 mt-1 ${
												lastMsg.isSelf ? 'pr-1 justify-end' : 'pl-9 justify-start'
											}`}
										>
											{!lastMsg.isSelf && (
												<span className="text-[12px] font-semibold text-[var(--c-ink-muted)]">{lastMsg.authorName}</span>
											)}
											<span className="text-[11px] text-[var(--c-ink-dim)]">{lastMsg.createdAt}</span>
										</div>
									</div>
								)
							}

							const { msg, idx } = entry
							const prev = idx > 0 ? messages[idx - 1] : null
							const next = idx < messages.length - 1 ? messages[idx + 1] : null
							const sameAuthorAsPrev = Boolean(
								prev && prev.authorId === msg.authorId && prev.isSelf === msg.isSelf
							)
							const isLastInGroup = !next || next.authorId !== msg.authorId || next.isSelf !== msg.isSelf
							const avatarUrl = safeMediaUrl(msg.authorAvatar)
							const isSelected = selectedMsgIds.has(msg.id)
							const isKept = keptMsgIds.has(msg.id)

							const att = msg.attachment
							const mediaUrl = att ? safeMediaUrl(att.url) : null
							const firstUrl = msg.content ? extractFirstUrl(msg.content) : null
							const hasFullBleedMedia = Boolean(
								att && mediaUrl && (att.kind === 'image' || att.kind === 'video') && !msg.replyTo
							)
							const isStandaloneDoc = Boolean(att && !msg.content && !msg.replyTo && att.kind === 'doc')
							const isJumboEmoji = Boolean(!att && !msg.replyTo && msg.content && getJumboEmojis(msg.content))

							return (
							<div
								key={msg.id}
								id={`msg-${msg.id}`}
								onDoubleClick={() => !selectionMode && onTriggerReply(msg)}
								onContextMenu={(e) => {
									e.preventDefault()
									hapticMenu()
									onOpenContextMenu(msg, e.clientX, e.clientY)
								}}
								onClick={() => selectionMode && onToggleSelect(msg.id)}
								onTouchStart={(e) => onTouchStart(msg, e)}
								onTouchMove={onTouchMove}
								onTouchEnd={(e) => onTouchEnd(msg, e)}
								onTouchCancel={onTouchCancel}
								className={`group relative flex flex-col rounded-2xl transition-colors duration-300 ${
									isSelected || highlightedMsgId === msg.id ? 'bg-[var(--c-accent)]/14 px-1.5 py-1' : ''
								} ${msg.isSelf ? 'items-end' : 'items-start'} ${
									idx === 0 ? '' : sameAuthorAsPrev ? 'mt-2.5' : 'mt-4'
								}`}
							>
								<div
									className={`flex items-end gap-2 w-full ${
										msg.isSelf ? 'justify-end pr-2' : 'justify-start'
									}`}
								>
									{selectionMode && (
										<span
											className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mb-2 ${
												isSelected
													? 'bg-[var(--c-accent)] border-[var(--c-accent)] text-[var(--c-coffee-deep)]'
													: 'border-[var(--c-ink-dim)]'
											}`}
										>
											{isSelected && (
												<svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
													<polyline points="20 6 9 17 4 12" />
												</svg>
											)}
										</span>
									)}

									{!msg.isSelf && (
										<div className="w-7 h-7 shrink-0 mb-0.5">
											{isLastInGroup ? (
												avatarUrl ? (
													<img
														src={avatarUrl}
														alt={msg.authorName}
														className="w-7 h-7 rounded-full object-cover"
													/>
												) : (
													<div className="w-7 h-7 rounded-full bg-[var(--c-coffee)] text-[var(--c-ink-body)] flex items-center justify-center text-[12px] font-bold">
														{msg.authorName?.[0]?.toUpperCase() || '?'}
													</div>
												)
											) : null}
										</div>
									)}

									{hasFullBleedMedia && att && mediaUrl ? (
										msg.content ? (
											<div
												className={`relative max-w-[82%] md:max-w-[66%] rounded-[14px] ${
													msg.isSelf
														? 'bg-[var(--c-bubble-self)] text-[var(--c-ink)] rounded-br-[3px]'
														: 'bg-[var(--c-coffee)] text-[var(--c-ink-body)] rounded-bl-[3px]'
												}`}
											>
												<SpeechBubbleTail
													side={msg.isSelf ? 'right' : 'left'}
													color={msg.isSelf ? 'var(--c-bubble-self)' : 'var(--c-coffee)'}
												/>
												<div className="overflow-hidden rounded-t-[14px]">
													{att.kind === 'image' ? (
														<button
															type="button"
															onClick={(e) => {
																e.stopPropagation()
																onOpenLightbox(mediaUrl, att.filename)
															}}
															className="block w-full bg-black/25 cursor-pointer group"
														>
															<img
																src={mediaUrl}
																alt={att.filename}
																loading="lazy"
																className="w-full max-h-[360px] object-cover transition-transform duration-200 group-hover:scale-[1.01]"
															/>
														</button>
													) : (
														<VideoMessageCard url={mediaUrl} filename={att.filename} />
													)}
												</div>
												<div className="px-3.5 py-2.5 text-[15px] font-medium tracking-[-0.01em] leading-[1.45] whitespace-pre-wrap break-words">
													<EmojiText text={msg.content} allowJumbo={false} />
													{firstUrl && <LinkPreviewCard url={firstUrl} />}
												</div>
											</div>
										) : (
											/* Borderless image/sticker/video with no awkward speech-bubble tail */
											<div className="relative max-w-[82%] md:max-w-[66%] rounded-[18px] overflow-hidden">
												{att.kind === 'image' ? (
													<button
														type="button"
														onClick={(e) => {
															e.stopPropagation()
															onOpenLightbox(mediaUrl, att.filename)
														}}
														className="block w-full cursor-pointer group"
													>
														<img
															src={mediaUrl}
															alt={att.filename}
															loading="lazy"
															className="w-full max-h-[360px] object-contain rounded-[18px] transition-transform duration-200 group-hover:scale-[1.01]"
														/>
													</button>
												) : (
													<VideoMessageCard url={mediaUrl} filename={att.filename} />
												)}
											</div>
										)
									) : isStandaloneDoc && att ? (
										<div className="max-w-[85%] md:max-w-[72%]">
											<DocumentMessageCard asset={att} url={mediaUrl} />
										</div>
									) : isJumboEmoji && msg.content ? (
										<div className="px-1 py-0.5">
											<EmojiText text={msg.content} allowJumbo />
										</div>
									) : (
										<div
											className={`relative max-w-[88%] md:max-w-[78%] rounded-[14px] px-3.5 py-2.5 text-[16px] font-medium tracking-[-0.01em] leading-[1.46] ${
												msg.isSelf
													? 'bg-[var(--c-bubble-self)] text-[var(--c-ink)] rounded-br-[3px]'
													: 'bg-[var(--c-coffee)] text-[var(--c-ink-body)] rounded-bl-[3px]'
											}`}
										>
											<SpeechBubbleTail
												side={msg.isSelf ? 'right' : 'left'}
												color={msg.isSelf ? 'var(--c-bubble-self)' : 'var(--c-coffee)'}
											/>

											{msg.replyTo && (
												<button
													type="button"
													onClick={(e) => {
														e.stopPropagation()
														if (msg.replyTo?.id) onScrollToMessage(msg.replyTo.id)
													}}
													className="mb-2 w-full text-left rounded-[10px] bg-black/25 hover:bg-black/35 px-3 py-2 border-l-[3px] border-[var(--c-accent)] flex flex-col gap-0.5 transition cursor-pointer"
												>
													<span className="text-[12px] font-bold text-[var(--c-accent)] leading-tight">
														{msg.replyTo.authorName}
													</span>
													<span className="text-[13px] font-normal text-[var(--c-ink-body)]/80 line-clamp-2 leading-snug">
														{msg.replyTo.excerpt}
													</span>
												</button>
											)}

											{att && att.kind === 'image' && mediaUrl && (
												<div className="mb-2">
													<ImageGroupCard
														images={[{ id: att.id, url: mediaUrl, filename: att.filename }]}
														onOpenLightbox={onOpenLightbox}
													/>
												</div>
											)}

											{att && att.kind === 'video' && mediaUrl && (
												<div className="mb-2">
													<VideoMessageCard url={mediaUrl} filename={att.filename} />
												</div>
											)}

											{att && att.kind === 'audio' && mediaUrl && (
												<VoiceNotePlayer asset={att} url={mediaUrl} isSelf={msg.isSelf} />
											)}

											{att && att.kind === 'doc' && (
												<div className="mb-2">
													<DocumentMessageCard asset={att} url={mediaUrl} />
												</div>
											)}

											{msg.content && (
												<div className="whitespace-pre-wrap break-words">
													<EmojiText text={msg.content} allowJumbo={!att && !msg.replyTo} />
												</div>
											)}
											{firstUrl && <LinkPreviewCard url={firstUrl} />}
										</div>
									)}
								</div>

								{(isLastInGroup || isKept || Boolean(msg.editedAt)) && (
									<div
										className={`flex items-center gap-2 mt-1.5 ${
											msg.isSelf ? 'pr-2.5 justify-end' : 'pl-9 justify-start'
										}`}
									>
										{!msg.isSelf && isLastInGroup && (
											<span className="text-[12px] font-semibold text-[var(--c-ink-muted)]">{msg.authorName}</span>
										)}
										{isLastInGroup && (
											<span className="text-[11px] text-[var(--c-ink-dim)]">{msg.createdAt}</span>
										)}
										{msg.editedAt && (
											<span className="text-[11px] italic text-[var(--c-ink-dim)]">edited</span>
										)}
										{isKept && (
											<span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--c-accent)]">
												<svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
													<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
												</svg>
												Starred
											</span>
										)}
									</div>
								)}
							</div>
						)
						})
					})()
				)}
				<div ref={messagesEndRef} />
			</div>
		</div>
	)
}
