import { useNavigate } from '@dex/router/client'
import { startSignIn } from '../../lib/auth'
import { useComposerActions } from '../hooks/useComposerActions'
import { useComposerState } from '../hooks/useComposerState'
import { useMessageInteractions } from '../hooks/useMessageInteractions'
import { useMessageSender } from '../hooks/useMessageSender'
import { usePaneGestures } from '../hooks/usePaneGestures'
import { useRealmMutations } from '../hooks/useRealmMutations'
import { useRealmsViewMode } from '../hooks/useRealmsViewMode'
import { useScheduledMessages } from '../hooks/useScheduledMessages'
import { useSpaceRealtime } from '../hooks/useSpaceRealtime'
import { useWorkspaceData } from '../hooks/useWorkspaceData'
import { useWorkspaceModals } from '../hooks/useWorkspaceModals'
import { AuthWelcomeScreen } from './AuthWelcomeScreen'
import { ConversationPane } from './ConversationPane'
import { EmptyRealmsView } from './EmptyRealmsView'
import { LeftRealmsPanel } from './LeftRealmsPanel'
import { RightSpacePanel } from './RightSpacePanel'
import { WorkspaceOverlays } from './WorkspaceOverlays'

/** Top-level 3-pane workspace shell composing data hooks, panes, and overlays. */
export function WorkspaceShell() {
	const navigate = useNavigate()
	const panes = usePaneGestures()
	const { viewMode, changeViewMode } = useRealmsViewMode()
	const modals = useWorkspaceModals()

	const workspace = useWorkspaceData({ onFocusConversation: panes.showCenter })
	const mutations = useRealmMutations(workspace)
	const composer = useComposerState(workspace.activeSpaceId)

	const interactions = useMessageInteractions({
		activeSpaceId: workspace.activeSpaceId,
		setMessagesBySpace: workspace.setMessagesBySpace,
		inputRef: composer.inputRef,
		onReplyStart: composer.collapseDock,
	})

	const sender = useMessageSender({
		session: workspace.session,
		activeSpaceId: workspace.activeSpaceId,
		persona: workspace.activePersona,
		replyTo: interactions.replyTo,
		setMessagesBySpace: workspace.setMessagesBySpace,
		setFilesBySpace: workspace.setFilesBySpace,
		onActiveTextQueued: () => {
			composer.setDraft('')
			interactions.setReplyTo(null)
		},
	})

	const composerActions = useComposerActions({
		composer,
		sender,
		activeSpaceId: workspace.activeSpaceId,
	})

	const scheduled = useScheduledMessages(sender.sendTextContent)

	useSpaceRealtime({
		session: workspace.session,
		activeSpaceId: workspace.activeSpaceId,
		activeSpaceName: workspace.activeSpace?.name,
		setMessagesBySpace: workspace.setMessagesBySpace,
	})

	if (!workspace.session && !workspace.demoMode) {
		return <AuthWelcomeScreen onSignIn={() => startSignIn()} onTryDemo={workspace.enterDemoMode} />
	}

	const { activeRealm, activeSpace, spaceFiles } = workspace
	const { mobilePane } = panes

	return (
		<div
			id="concord-app-root"
			onTouchStart={panes.onTouchStart}
			onTouchEnd={panes.onTouchEnd}
			onContextMenu={(e) => {
				const tag = (e.target as HTMLElement)?.tagName
				if (tag !== 'INPUT' && tag !== 'TEXTAREA') e.preventDefault()
			}}
			className="h-[100dvh] w-full overflow-hidden bg-[var(--c-bg)] text-[var(--c-ink-body)] flex relative select-none"
		>
			<div
				className={`fixed inset-y-0 left-0 z-10 w-[82vw] max-w-[320px] lg:static lg:z-auto lg:w-[292px] transition-opacity duration-300 ${
					mobilePane === 'left'
						? 'opacity-100 pointer-events-auto'
						: 'opacity-0 pointer-events-none lg:opacity-100 lg:pointer-events-auto'
				}`}
			>
				<LeftRealmsPanel
					realms={workspace.realms}
					activeRealmId={activeRealm?.id || ''}
					viewMode={viewMode}
					onChangeViewMode={changeViewMode}
					onSelectRealm={workspace.selectRealm}
					onCreateRealm={() => modals.setCreateRealmOpen(true)}
					onOpenSettings={() => navigate('/settings')}
					pendingInvites={workspace.pendingInvites}
					onAcceptInvite={(realmId) => void workspace.acceptInvite(realmId)}
					onDeclineInvite={(realmId) => void workspace.declineInvite(realmId)}
					session={workspace.session}
					onSignIn={() => startSignIn()}
					onSignOut={workspace.signOut}
				/>
			</div>

			<main
				onClick={() => {
					if (mobilePane !== 'center') panes.showCenter()
				}}
				className={`flex-1 min-w-0 h-full flex flex-col bg-[var(--c-bg)] relative z-20 transition-[transform,border-radius] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:translate-x-0 lg:rounded-none ${
					mobilePane === 'left'
						? 'translate-x-[82vw] sm:translate-x-[320px] rounded-l-3xl shadow-[-18px_0_48px_rgba(0,0,0,0.75)] overflow-hidden'
						: mobilePane === 'right'
							? '-translate-x-[84vw] sm:-translate-x-[340px] rounded-r-3xl shadow-[18px_0_48px_rgba(0,0,0,0.75)] overflow-hidden'
							: 'translate-x-0'
				}`}
			>
				{!activeRealm || !activeSpace ? (
					<EmptyRealmsView
						loadingRealms={workspace.loadingRealms}
						pendingInvites={workspace.pendingInvites}
						onAcceptInvite={(realmId) => void workspace.acceptInvite(realmId)}
						onDeclineInvite={(realmId) => void workspace.declineInvite(realmId)}
						onCreateRealm={() => modals.setCreateRealmOpen(true)}
						onOpenRealms={panes.showRealms}
					/>
				) : (
					<ConversationPane
						realm={activeRealm}
						space={activeSpace}
						workspace={workspace}
						composer={composer}
						composerActions={composerActions}
						interactions={interactions}
						sender={sender}
						scheduled={scheduled}
						modals={modals}
					/>
				)}
			</main>

			{activeSpace && (
				<div
					className={`fixed inset-y-0 right-0 z-10 w-[84vw] max-w-[340px] lg:static lg:z-auto lg:w-[320px] transition-opacity duration-300 ${
						mobilePane === 'right'
							? 'opacity-100 pointer-events-auto'
							: 'opacity-0 pointer-events-none lg:opacity-100 lg:pointer-events-auto'
					}`}
				>
					<RightSpacePanel space={activeSpace} files={spaceFiles} />
				</div>
			)}

			<WorkspaceOverlays
				workspace={workspace}
				mutations={mutations}
				composer={composer}
				interactions={interactions}
				sender={sender}
				scheduled={scheduled}
				modals={modals}
			/>
		</div>
	)
}
