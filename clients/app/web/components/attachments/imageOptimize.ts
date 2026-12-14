import { getSession } from '../../../lib/auth'
import { uploadFile } from '../../../lib/storage'
import type { FileAsset } from '../../../lib/types'
import { isUuid } from '../../../lib/url'
import type { CropMode, DeviceGalleryItem, StagedAttachment } from './types'

export function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export async function optimizeImageToWebP(file: File, rotationDeg: number, cropMode: CropMode): Promise<File> {
	// Skip re-encoding if no edits were applied and file is already web-friendly
	if (rotationDeg === 0 && cropMode === 'original' && file.size < 2.5 * 1024 * 1024) {
		return file
	}
	try {
		const bitmap = await createImageBitmap(file)
		const maxDim = 1600
		let sx = 0
		let sy = 0
		let sw = bitmap.width
		let sh = bitmap.height

		if (cropMode === 'square') {
			const side = Math.min(bitmap.width, bitmap.height)
			sx = Math.floor((bitmap.width - side) / 2)
			sy = Math.floor((bitmap.height - side) / 2)
			sw = side
			sh = side
		}

		const scale = Math.min(1, maxDim / Math.max(sw, sh))
		const drawW = Math.max(1, Math.round(sw * scale))
		const drawH = Math.max(1, Math.round(sh * scale))
		const normalizedRot = ((rotationDeg % 360) + 360) % 360
		const swap = normalizedRot === 90 || normalizedRot === 270

		const canvas = document.createElement('canvas')
		canvas.width = swap ? drawH : drawW
		canvas.height = swap ? drawW : drawH

		const ctx = canvas.getContext('2d')
		if (!ctx) {
			bitmap.close()
			return file
		}

		ctx.translate(canvas.width / 2, canvas.height / 2)
		ctx.rotate((normalizedRot * Math.PI) / 180)
		ctx.drawImage(bitmap, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH)
		bitmap.close()

		const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.84))
		if (!blob) return file
		const base = file.name.replace(/\.[^.]+$/, '') || 'photo'
		return new File([blob], `${base}.webp`, { type: 'image/webp' })
	} catch {
		return file
	}
}

export async function uploadStagedAttachment(
	item: StagedAttachment,
	spaceId: string
): Promise<FileAsset> {
	const fileToUpload =
		item.kind === 'image'
			? await optimizeImageToWebP(item.file, item.rotation, item.cropMode)
			: item.file

	const isLiveSignedIn = Boolean(getSession()?.access_token && isUuid(spaceId))
	try {
		const uploaded = await uploadFile(fileToUpload, isUuid(spaceId) ? spaceId : undefined)
		return {
			id: uploaded.id,
			spaceId,
			filename: uploaded.filename,
			contentType: uploaded.content_type,
			sizeBytes: uploaded.size_bytes,
			url: uploaded.url,
			kind: item.kind,
			previewText: item.textPreview,
			createdAt: 'Just now',
		}
	} catch (err) {
		if (isLiveSignedIn) {
			throw err instanceof Error ? err : new Error('Upload failed')
		}
		return {
			id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
			spaceId,
			filename: fileToUpload.name,
			contentType: fileToUpload.type || 'application/octet-stream',
			sizeBytes: fileToUpload.size,
			url: item.previewUrl || URL.createObjectURL(fileToUpload),
			kind: item.kind,
			previewText: item.textPreview,
			createdAt: 'Just now',
		}
	}
}

export function createDeviceGalleryItems(files: File[]): DeviceGalleryItem[] {
	const now = Date.now()
	return files.map((file, idx) => ({
		id: `dev-${now}-${idx}`,
		file,
		previewUrl: URL.createObjectURL(file),
		kind: file.type.startsWith('video/') ? 'video' : 'image',
	}))
}

export function toStagedAttachment(item: DeviceGalleryItem): StagedAttachment {
	return {
		id: item.id,
		file: item.file,
		previewUrl: item.previewUrl,
		kind: item.kind,
		rotation: 0,
		cropMode: 'original',
	}
}

export async function createStagedDocument(file: File): Promise<StagedAttachment> {
	const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
	let textPreview: string | undefined
	if (
		!isPdf &&
		(file.type.startsWith('text/') ||
			file.type === 'application/json' ||
			/\.(md|txt|json|csv|ts|tsx|js|jsx|py|go|rs|ex|exs|css|html|yaml|yml)$/i.test(file.name))
	) {
		textPreview = (await file.text()).slice(0, 4000)
	}
	return {
		id: `doc-${Date.now()}`,
		file,
		previewUrl: URL.createObjectURL(file),
		kind: 'doc',
		rotation: 0,
		cropMode: 'original',
		isPdf,
		textPreview,
	}
}
