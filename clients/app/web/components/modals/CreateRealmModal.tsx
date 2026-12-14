import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { createRealm, type ApiRealm } from '../../../lib/api'
import { uploadFile } from '../../../lib/storage'
import { optimizeImageToWebP, type CropMode } from '../AttachmentTray'
import { Button } from '../reuse'
import { appToast } from '../ToastProvider'
import { CoverImagePicker } from './CoverImagePicker'
import { SpinnerIcon } from './modalIcons'
import { ModalShell } from './ModalShell'
import { slugify } from './modalUtils'

export interface CreateRealmModalProps {
	onClose: () => void
	onCreated?: (realm: ApiRealm) => void
	onSubmit?: (params: {
		name: string
		slug: string
		description?: string
		banner_url?: string
	}) => Promise<ApiRealm | void> | void
}

export function CreateRealmModal({ onClose, onCreated, onSubmit }: CreateRealmModalProps) {
	const [name, setName] = useState('')
	const [description, setDescription] = useState('')
	const [coverUrl, setCoverUrl] = useState<string | undefined>(undefined)
	const [coverFile, setCoverFile] = useState<File | null>(null)
	const [coverPreview, setCoverPreview] = useState<string | null>(null)
	const [coverCrop, setCoverCrop] = useState<CropMode>('square')
	const [coverRotation, setCoverRotation] = useState(0)
	const [uploading, setUploading] = useState(false)
	const [submitting, setSubmitting] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const fileInputRef = useRef<HTMLInputElement | null>(null)
	const coverUploadSeqRef = useRef(0)

	useEffect(() => {
		return () => {
			if (coverPreview?.startsWith('blob:')) {
				URL.revokeObjectURL(coverPreview)
			}
		}
	}, [coverPreview])

	const derivedSlug = slugify(name)

	const uploadCoverWithEdits = async (file: File, rotation: number, crop: CropMode) => {
		const seq = ++coverUploadSeqRef.current
		setError(null)
		setUploading(true)
		try {
			const optimized = await optimizeImageToWebP(file, rotation, crop)
			const uploaded = await uploadFile(optimized)
			if (coverUploadSeqRef.current !== seq) return
			setCoverUrl(uploaded.url)
		} catch (err) {
			if (coverUploadSeqRef.current !== seq) return
			setCoverUrl(undefined)
			const msg = err instanceof Error ? err.message : 'Could not upload image'
			setError(msg)
			appToast.error(msg)
		} finally {
			if (coverUploadSeqRef.current === seq) {
				setUploading(false)
			}
		}
	}

	const handleCoverChange = async (e: ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0]
		if (!file) return

		if (!file.type.startsWith('image/')) {
			setError('Please choose an image file.')
			return
		}

		setCoverFile(file)
		setCoverRotation(0)
		setCoverCrop('square')
		setCoverPreview(URL.createObjectURL(file))
		await uploadCoverWithEdits(file, 0, 'square')
	}

	const handleClearCover = () => {
		coverUploadSeqRef.current += 1
		setUploading(false)
		setCoverFile(null)
		setCoverUrl(undefined)
		setCoverPreview(null)
		setCoverRotation(0)
		if (fileInputRef.current) {
			fileInputRef.current.value = ''
		}
	}

	const handleRotateCover = () => {
		if (!coverFile) return
		const nextRot = (coverRotation + 90) % 360
		setCoverRotation(nextRot)
		void uploadCoverWithEdits(coverFile, nextRot, coverCrop)
	}

	const handleToggleCrop = () => {
		if (!coverFile) return
		const nextCrop: CropMode = coverCrop === 'square' ? 'original' : 'square'
		setCoverCrop(nextCrop)
		void uploadCoverWithEdits(coverFile, coverRotation, nextCrop)
	}

	const handleSubmit = async (e: FormEvent) => {
		e.preventDefault()
		const trimmedName = name.trim()
		if (!trimmedName) {
			setError('Enter a name for your realm.')
			return
		}
		if (uploading) return

		setSubmitting(true)
		setError(null)
		try {
			const payload = {
				name: trimmedName,
				slug: derivedSlug || `realm-${Date.now().toString(36)}`,
				description: description.trim() || undefined,
				banner_url: coverUrl,
			}

			const created = onSubmit ? await onSubmit(payload) : await createRealm(payload)
			if (created) {
				onCreated?.(created)
			}
			appToast.success(`Created ${trimmedName}`)
			onClose()
		} catch (err) {
			const msg = err instanceof Error ? err.message : 'Could not create realm'
			setError(msg)
			appToast.error(msg)
		} finally {
			setSubmitting(false)
		}
	}

	return (
		<ModalShell title="Create a new realm" onClose={onClose}>
			<form onSubmit={handleSubmit} className="space-y-4">
				<CoverImagePicker
					fileInputRef={fileInputRef}
					coverPreview={coverPreview}
					coverFile={coverFile}
					coverUrl={coverUrl}
					coverCrop={coverCrop}
					coverRotation={coverRotation}
					uploading={uploading}
					onFileChange={handleCoverChange}
					onRotate={handleRotateCover}
					onToggleCrop={handleToggleCrop}
					onClear={handleClearCover}
				/>

				<div className="space-y-1.5">
					<label htmlFor="realm-name" className="block text-[12px] font-semibold text-[var(--c-ink-muted)]">
						Name
					</label>
					<input
						id="realm-name"
						type="text"
						value={name}
						onChange={(e) => setName(e.target.value)}
						placeholder="e.g. Night Reading Collective"
						maxLength={64}
						autoFocus
						className="w-full px-4 py-3 rounded-2xl bg-[var(--c-surface-2)] focus:outline-none text-[15px] text-[var(--c-ink)] placeholder:text-[var(--c-ink-dim)] transition"
					/>
				</div>

				<div className="space-y-1.5">
					<label htmlFor="realm-description" className="block text-[12px] font-semibold text-[var(--c-ink-muted)]">
						Description
					</label>
					<textarea
						id="realm-description"
						value={description}
						onChange={(e) => setDescription(e.target.value)}
						placeholder="What brings people together here?"
						rows={3}
						maxLength={280}
						className="w-full px-4 py-3 rounded-2xl bg-[var(--c-surface-2)] focus:outline-none text-[15px] text-[var(--c-ink)] placeholder:text-[var(--c-ink-dim)] resize-none transition"
					/>
				</div>

				{error && (
					<p className="text-[13px] font-medium text-red-400 text-center px-1">{error}</p>
				)}

				<div className="flex items-center justify-end gap-2 pt-2">
					<Button variant="secondary" onClick={onClose} className="rounded-full">
						Cancel
					</Button>
					<Button
						type="submit"
						variant="primary"
						disabled={submitting || uploading || !name.trim()}
						className="px-6 rounded-full"
					>
						{submitting && <SpinnerIcon className="w-4 h-4" />}
						Create Realm
					</Button>
				</div>
			</form>
		</ModalShell>
	)
}
