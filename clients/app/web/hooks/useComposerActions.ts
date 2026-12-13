import { replaceEmojiShortcodes } from '../../lib/emoji'
import { hasNativeGallery } from '../../lib/gallery'
import type { ChatMessage, FileAsset } from '../../lib/types'
import { uploadStagedAttachment, type StagedAttachment } from '../components/AttachmentTray'
import { appToast } from '../components/ToastProvider'
import type { ComposerState } from './useComposerState'
import type { MessageSender } from './useMessageSender'

interface UseComposerActionsOptions {
	composer: ComposerState
	sender: MessageSender
	activeSpaceId: string
	editingMsg: ChatMessage | null
	onFinishEdit: () => void
}

const TEXT_PREVIEW_LIMIT = 4000
const TEXT_FILE_PATTERN = /\.(md|txt|json|csv)$/i
const DIRECT_GIF_PATTERN = /^https?:\/\/\S+\.(gif|webp)(\?\S*)?$/i
const GIF_HOST_PATTERN = /^https?:\/\/(media\d?\.giphy\.com|media\.tenor\.com|c\.tenor\.com)\/\S+$/i

async function stageFile(file: File, index: number): Promise<StagedAttachment> {
	const isImage = file.type.startsWith('image/')
	const isVideo = file.type.startsWith('video/')
	const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
	const isPlainText = file.type.startsWith('text/') || TEXT_FILE_PATTERN.test(file.name)
	const textPreview =
		!isImage && !isVideo && !isPdf && isPlainText ? (await file.text()).slice(0, TEXT_PREVIEW_LIMIT) : undefined

	return {
		id: `web-${Date.now()}-${index}`,
		file,
		previewUrl: URL.createObjectURL(file),
		kind: isImage ? 'image' : isVideo ? 'video' : 'doc',
		rotation: 0,
		cropMode: 'original',
		isPdf,
		textPreview,
	}
}

/** Sending, picking and pasting from the composer: text, staged media, GIF links. */
export function useComposerActions({
	composer,
	sender,
	activeSpaceId,
	editingMsg,
	onFinishEdit,
}: UseComposerActionsOptions) {
	const {
		draft,
		setDraft,
		stagedAttachments,
		setStagedAttachments,
		isSendingStaged,
		setIsSendingStaged,
		setOpenTray,
		webFileInputRef,
	} = composer

	const sendStagedAttachments = async () => {
		if (isSendingStaged) return
		setIsSendingStaged(true)
		const items = [...stagedAttachments]
		const caption = items.length === 1 ? replaceEmojiShortcodes(draft.trim()) || undefined : undefined
		setStagedAttachments([])
		setDraft('')
		setOpenTray('none')
		try {
			for (const item of items) {
				const asset = await uploadStagedAttachment(item, activeSpaceId)
				await sender.sendAsset(asset, caption)
			}
		} catch (err) {
			appToast.error(err instanceof Error ? err.message : 'Upload failed')
		} finally {
			setIsSendingStaged(false)
		}
	}

	const submit = async (e?: React.FormEvent) => {
		e?.preventDefault()
		if (editingMsg) {
			const updatedText = replaceEmojiShortcodes(draft).trim()
			onFinishEdit()
			setDraft('')
			if (updatedText && updatedText !== editingMsg.content.trim()) {
				await sender.editMessageContent(editingMsg, updatedText)
			}
			return
		}
		if (stagedAttachments.length > 0) {
			await sendStagedAttachments()
			return
		}
		await sender.sendTextContent(replaceEmojiShortcodes(draft))
	}

	const pickWebFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const files = Array.from(e.target.files || [])
		e.target.value = ''
		if (files.length === 0) return
		const staged = await Promise.all(files.map(stageFile))
		setStagedAttachments((prev) => [...prev, ...staged])
	}

	const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
		const dt = e.clipboardData
		if (!dt) return

		// Pasted image binaries (screenshots, keyboard GIFs, copied images)
		const pastedImages: File[] = []
		for (const item of Array.from(dt.items || [])) {
			if (item.kind !== 'file' || !item.type.startsWith('image/')) continue
			const file = item.getAsFile()
			if (file) pastedImages.push(file)
		}
		if (pastedImages.length > 0) {
			e.preventDefault()
			const staged: StagedAttachment[] = pastedImages.map((file, idx) => ({
				id: `paste-${Date.now()}-${idx}`,
				file,
				previewUrl: URL.createObjectURL(file),
				kind: 'image',
				rotation: 0,
				cropMode: 'original',
			}))
			setStagedAttachments((prev) => [...prev, ...staged])
			appToast.success(pastedImages.length === 1 ? 'Image ready to send' : `${pastedImages.length} images ready`)
			return
		}

		// Pasted direct GIF link (Tenor, Giphy, social apps)
		const text = dt.getData('text/plain')?.trim() || ''
		if (DIRECT_GIF_PATTERN.test(text) || GIF_HOST_PATTERN.test(text)) {
			e.preventDefault()
			const gif: FileAsset = {
				id: `gif-${Date.now()}`,
				spaceId: activeSpaceId,
				filename: 'sticker.gif',
				contentType: 'image/gif',
				sizeBytes: 0,
				url: text,
				kind: 'image',
				createdAt: 'Just now',
			}
			void sender.sendAsset(gif)
			appToast.success('GIF sent')
		}
	}

	const toggleMedia = () => {
		if (hasNativeGallery()) {
			if (composer.openTray === 'media') {
				setOpenTray('none')
				composer.inputRef.current?.focus()
			} else {
				composer.inputRef.current?.blur()
				setOpenTray('media')
			}
		} else {
			webFileInputRef.current?.click()
		}
	}

	const toggleStickers = () => {
		if (composer.openTray === 'stickers') {
			setOpenTray('none')
			composer.inputRef.current?.focus()
		} else {
			composer.inputRef.current?.blur()
			setOpenTray('stickers')
		}
	}

	const handleInputFocus = () => {
		composer.setOrbBarExpanded(false)
		setOpenTray('none')
	}

	return { submit, pickWebFiles, handlePaste, toggleMedia, toggleStickers, handleInputFocus }
}

export type ComposerActions = ReturnType<typeof useComposerActions>
