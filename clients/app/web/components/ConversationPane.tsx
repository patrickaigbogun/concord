import { useEffect, useRef } from 'react'
import { isLiveId } from '../../lib/mappers'
import type { Realm, Space } from '../../lib/types'
import { useVoiceRecorder } from '../../lib/useVoiceRecorder'
import { useKeyboardHeight } from '../hooks/useKeyboardHeight'
import type { ComposerActions } from '../hooks/useComposerActions'
import type { ComposerState } from '../hooks/useComposerState'
import type { MessageInteractions } from '../hooks/useMessageInteractions'
import type { MessageSender } from '../hooks/useMessageSender'
import type { ScheduledMessages } from '../hooks/useScheduledMessages'
import type { WorkspaceData } from '../hooks/useWorkspaceData'
import type { WorkspaceModals } from '../hooks/useWorkspaceModals'
import { appToast } from './ToastProvider'
import { AttachmentTray } from './AttachmentTray'
import { ChatStream } from './ChatStream'
import { MessageComposer } from './MessageComposer'
import { SpaceHeader } from './SpaceHeader'
import { SpaceOrbBar } from './SpaceOrbBar'
import { StickerGifTray } from './StickerGifTray'

interface ConversationPaneProps {
	realm: Realm
	space: Space
	workspace: WorkspaceData
	composer: ComposerState
	composerActions: ComposerActions
	interactions: MessageInteractions
	sender: MessageSender
	scheduled: ScheduledMessages
	modals: WorkspaceModals
}

/** The active Space: header, message stream, composer dock and media trays. */
export function ConversationPane({
	realm,
	space,
	workspace,
	composer,
	composerActions,
	interactions,
	sender,
	scheduled,
	modals,
}: ConversationPaneProps) {
	const messagesEndRef = useRef<HTMLDivElement>(null)
	const keyboardHeight = useKeyboardHeight()
	const { messages } = workspace

	const voice = useVoiceRecorder({
		activeSpaceId: space.id,
		hasSession: Boolean(workspace.session?.access_token),
		onBeforeStart: composer.collapseDock,
		onSendAsset: sender.sendAsset,
		onError: (msg) => appToast.error(msg),
	})

	useEffect(() => {
		voice.cancel()
	}, [space.id, voice.cancel])

	useEffect(() => {
		messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
	}, [messages.length, space.id])

	const isFreshRealm = realm.spaces.length <= 1 && !realm.isDirect

	const openAddMembers = () => {
		modals.setInviteTarget(
			isFreshRealm
				? { kind: 'realm', id: realm.id, name: realm.name }
				: { kind: 'space', id: space.id, name: space.name, realmId: realm.id }
		)
	}

	return (
		<>
			<SpaceHeader
				space={space}
				selectionMode={interactions.selectionMode}
				selectedCount={interactions.selectedMsgIds.size}
				onCancelSelection={interactions.cancelSelection}
				onDeleteSelected={() => interactions.deleteMessages(Array.from(interactions.selectedMsgIds))}
				onOpenDetails={() => modals.setSpaceDrawerOpen(true)}
			/>

			<ChatStream
				spaceName={space.name}
				messages={messages}
				selectionMode={interactions.selectionMode}
				selectedMsgIds={interactions.selectedMsgIds}
				keptMsgIds={interactions.keptMsgIds}
				highlightedMsgId={interactions.highlightedMsgId}
				openTray={composer.openTray}
				orbBarExpanded={composer.orbBarExpanded}
				messagesEndRef={messagesEndRef}
				onTriggerReply={interactions.triggerReply}
				onOpenContextMenu={interactions.openContextMenuAt}
				onToggleSelect={interactions.toggleSelect}
				onTouchStart={interactions.onMessageTouchStart}
				onTouchMove={interactions.onMessageTouchMove}
				onTouchEnd={interactions.onMessageTouchEnd}
				onTouchCancel={interactions.onMessageTouchCancel}
				onOpenLightbox={(url, filename) => modals.setLightboxImage({ url, filename })}
				onScrollToMessage={interactions.scrollToMessage}
				showRealmEmptyActions={isFreshRealm}
				onAddMembers={isLiveId(space.id) ? openAddMembers : undefined}
				onAddSpace={() => modals.setCreateSpaceOpen(true)}
			/>

			<div
				className={
					composer.openTray === 'none'
						? 'pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col bg-transparent'
						: 'relative z-20 flex flex-col bg-transparent shrink-0'
				}
			>
				<SpaceOrbBar
					spaces={realm.spaces}
					activeSpaceId={space.id}
					expanded={composer.orbBarExpanded}
					onToggleExpanded={() => composer.setOrbBarExpanded((v) => !v)}
					onSelectSpace={workspace.setActiveSpaceId}
				/>

				<input
					ref={composer.webFileInputRef}
					type="file"
					accept="image/*,video/*,.pdf,.md,.txt,.json,.csv,.doc,.docx"
					multiple
					onChange={(e) => void composerActions.pickWebFiles(e)}
					className="hidden"
				/>

				<MessageComposer
					spaceName={space.name}
					draft={composer.draft}
					onDraftChange={composer.setDraft}
					replyTo={interactions.replyTo}
					replyPulse={interactions.replyPulse}
					onCancelReply={() => interactions.setReplyTo(null)}
					editingMsg={interactions.editingMsg}
					onCancelEdit={interactions.cancelEdit}
					openTray={composer.openTray}
					onToggleMedia={composerActions.toggleMedia}
					onToggleStickers={composerActions.toggleStickers}
					stagedAttachments={composer.stagedAttachments}
					onRemoveStaged={(id) =>
						composer.setStagedAttachments((prev) => prev.filter((item) => item.id !== id))
					}
					onClearStaged={() => composer.setStagedAttachments([])}
					stagedCount={composer.stagedAttachments.length}
					isSendingStaged={composer.isSendingStaged}
					scheduledMessages={scheduled.scheduledMessages.filter((s) => s.spaceId === space.id)}
					onOpenSchedule={() => scheduled.setScheduleOpen(true)}
					onCancelScheduled={scheduled.cancelScheduled}
					onSendScheduledNow={scheduled.sendScheduledNow}
					voiceOpen={voice.open}
					voiceUploading={voice.isUploading}
					voiceSeconds={voice.seconds}
					voiceLevelBars={voice.levelBars}
					onStartVoice={() => void voice.start()}
					onCancelVoice={voice.cancel}
					onStopAndSendVoice={voice.stopAndSend}
					onSubmit={composerActions.submit}
					onInputFocus={composerActions.handleInputFocus}
					onPaste={composerActions.handlePaste}
					inputRef={composer.inputRef}
				/>
			</div>

			{composer.openTray === 'media' && (
				<AttachmentTray
					spaceId={space.id}
					keyboardHeight={keyboardHeight}
					galleryItems={composer.deviceGallery}
					stagedAttachments={composer.stagedAttachments}
					onChangeStaged={composer.setStagedAttachments}
					onAddGalleryItems={(items) => composer.setDeviceGallery((prev) => [...items, ...prev])}
					onClose={() => composer.setOpenTray('none')}
				/>
			)}

			{composer.openTray === 'stickers' && (
				<StickerGifTray
					spaceId={space.id}
					keyboardHeight={keyboardHeight}
					onClose={() => composer.setOpenTray('none')}
					onSendGif={(asset) => void sender.sendAsset(asset)}
				/>
			)}
		</>
	)
}
