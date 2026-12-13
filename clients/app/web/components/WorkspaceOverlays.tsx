import { isLiveId } from '../../lib/mappers'
import type { ComposerState } from '../hooks/useComposerState'
import type { MessageInteractions } from '../hooks/useMessageInteractions'
import type { MessageSender } from '../hooks/useMessageSender'
import type { useRealmMutations } from '../hooks/useRealmMutations'
import type { ScheduledMessages } from '../hooks/useScheduledMessages'
import type { WorkspaceData } from '../hooks/useWorkspaceData'
import type { WorkspaceModals } from '../hooks/useWorkspaceModals'
import {
	ForwardMessageSheet,
	ImageLightbox,
	MessageContextMenu,
	MessageInfoPopover,
	ScheduleMessageSheet,
} from './ChatOverlays'
import { CreateRealmModal, CreateSpaceModal } from './CreateModals'
import { InviteMembersModal } from './InviteMembersModal'
import { SpaceDetailsDrawer } from './SpaceDetailsDrawer'
import { appToast } from './ToastProvider'

interface WorkspaceOverlaysProps {
	workspace: WorkspaceData
	mutations: ReturnType<typeof useRealmMutations>
	composer: ComposerState
	interactions: MessageInteractions
	sender: MessageSender
	scheduled: ScheduledMessages
	modals: WorkspaceModals
}

/** All workspace modals, sheets, popovers, and drawers. */
export function WorkspaceOverlays({
	workspace,
	mutations,
	composer,
	interactions,
	sender,
	scheduled,
	modals,
}: WorkspaceOverlaysProps) {
	const { session, activeRealm, activeSpace, activePersona } = workspace

	return (
		<>
			{interactions.contextMenu && (
				<MessageContextMenu
					msg={interactions.contextMenu.msg}
					x={interactions.contextMenu.x}
					y={interactions.contextMenu.y}
					isKept={interactions.keptMsgIds.has(interactions.contextMenu.msg.id)}
					onClose={() => interactions.setContextMenu(null)}
					onReply={interactions.triggerReply}
					onEdit={interactions.triggerEdit}
					onCopy={(msg) => void interactions.copyMessage(msg)}
					onSelect={interactions.beginSelection}
					onForward={interactions.beginForward}
					onToggleKeep={interactions.toggleKept}
					onCheckInfo={interactions.showInfo}
					onDelete={(msgId) => interactions.deleteMessages([msgId])}
				/>
			)}

			{interactions.infoMsg && (
				<MessageInfoPopover msg={interactions.infoMsg} onClose={() => interactions.setInfoMsg(null)} />
			)}

			{interactions.forwardMsg && activeRealm && (
				<ForwardMessageSheet
					spaces={activeRealm.spaces}
					onForwardToSpace={(sp) => {
						const msg = interactions.forwardMsg
						if (!msg) return
						void sender.sendTextContent(msg.content || msg.attachment?.filename || '', sp.id)
						interactions.setForwardMsg(null)
						appToast.success(`Forwarded to ${sp.name}`)
					}}
					onClose={() => interactions.setForwardMsg(null)}
				/>
			)}

			{modals.spaceDrawerOpen && activeRealm && activeSpace && (
				<SpaceDetailsDrawer
					realm={activeRealm}
					space={activeSpace}
					role="curator"
					persona={activePersona}
					defaultTitle={session?.user.display_name || 'Concord Member'}
					onSelectSpace={workspace.setActiveSpaceId}
					onCreateSpace={() => modals.setCreateSpaceOpen(true)}
					onInviteSpaceMembers={
						isLiveId(activeSpace.id)
							? () =>
									modals.setInviteTarget({
										kind: 'space',
										id: activeSpace.id,
										name: activeSpace.name,
										realmId: activeRealm.id,
									})
							: undefined
					}
					onInviteRealmMembers={
						isLiveId(activeRealm.id) && !activeRealm.isDirect
							? () =>
									modals.setInviteTarget({
										kind: 'realm',
										id: activeRealm.id,
										name: activeRealm.name,
									})
							: undefined
					}
					onUpdateSpace={mutations.updateSpaceDetails}
					onSavePersona={mutations.savePersona}
					onClose={() => modals.setSpaceDrawerOpen(false)}
				/>
			)}

			{modals.createRealmOpen && (
				<CreateRealmModal
					onClose={() => modals.setCreateRealmOpen(false)}
					onSubmit={mutations.submitRealm}
				/>
			)}

			{modals.inviteTarget && (
				<InviteMembersModal
					target={modals.inviteTarget}
					currentUserId={session?.user.id}
					onClose={() => modals.setInviteTarget(null)}
				/>
			)}

			{modals.createSpaceOpen && activeRealm && (
				<CreateSpaceModal
					realmId={activeRealm.id}
					realmName={activeRealm.name}
					currentSpaceCount={activeRealm.spaces.length}
					onClose={() => modals.setCreateSpaceOpen(false)}
					onSubmit={mutations.submitSpace}
				/>
			)}

			{scheduled.scheduleOpen && composer.draft.trim() && activeSpace && (
				<ScheduleMessageSheet
					draftText={composer.draft.trim()}
					onSchedule={(sendAt) => {
						scheduled.schedule(activeSpace.id, composer.draft.trim(), sendAt)
						composer.setDraft('')
					}}
					onClose={() => scheduled.setScheduleOpen(false)}
				/>
			)}

			{modals.lightboxImage && (
				<ImageLightbox
					url={modals.lightboxImage.url}
					filename={modals.lightboxImage.filename}
					onClose={() => modals.setLightboxImage(null)}
				/>
			)}
		</>
	)
}
