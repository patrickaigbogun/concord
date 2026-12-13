import { useEffect, useRef, useState } from 'react'
import type { DeviceGalleryItem, StagedAttachment } from '../components/AttachmentTray'

export type ComposerTray = 'none' | 'media' | 'stickers'

/** Raw composer state: draft text, open tray, and staged media. Behaviour lives in sibling hooks. */
export function useComposerState(activeSpaceId: string) {
	const [draft, setDraft] = useState('')
	const [openTray, setOpenTray] = useState<ComposerTray>('none')
	const [orbBarExpanded, setOrbBarExpanded] = useState(false)
	const [stagedAttachments, setStagedAttachments] = useState<StagedAttachment[]>([])
	const [deviceGallery, setDeviceGallery] = useState<DeviceGalleryItem[]>([])
	const [isSendingStaged, setIsSendingStaged] = useState(false)

	const inputRef = useRef<HTMLTextAreaElement>(null)
	const webFileInputRef = useRef<HTMLInputElement>(null)

	useEffect(() => {
		setOpenTray('none')
	}, [activeSpaceId])

	const collapseDock = () => {
		setOpenTray('none')
		setOrbBarExpanded(false)
	}

	return {
		draft,
		setDraft,
		openTray,
		setOpenTray,
		orbBarExpanded,
		setOrbBarExpanded,
		stagedAttachments,
		setStagedAttachments,
		deviceGallery,
		setDeviceGallery,
		isSendingStaged,
		setIsSendingStaged,
		inputRef,
		webFileInputRef,
		collapseDock,
	}
}

export type ComposerState = ReturnType<typeof useComposerState>
