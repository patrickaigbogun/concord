import { useState } from 'react'
import type { InviteTarget } from '../components/InviteMembersModal'

/** Open/closed state for the workspace's drawers and modals. */
export function useWorkspaceModals() {
	const [createRealmOpen, setCreateRealmOpen] = useState(false)
	const [createSpaceOpen, setCreateSpaceOpen] = useState(false)
	const [spaceDrawerOpen, setSpaceDrawerOpen] = useState(false)
	const [inviteTarget, setInviteTarget] = useState<InviteTarget | null>(null)
	const [lightboxImage, setLightboxImage] = useState<{ url: string; filename: string } | null>(null)

	return {
		createRealmOpen,
		setCreateRealmOpen,
		createSpaceOpen,
		setCreateSpaceOpen,
		spaceDrawerOpen,
		setSpaceDrawerOpen,
		inviteTarget,
		setInviteTarget,
		lightboxImage,
		setLightboxImage,
	}
}

export type WorkspaceModals = ReturnType<typeof useWorkspaceModals>
