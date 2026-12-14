import type { ChangeEvent, RefObject } from 'react'
import type { CropMode } from '../AttachmentTray'
import { CheckIcon, SpinnerIcon, UploadCloudIcon } from './modalIcons'

interface CoverImagePickerProps {
	fileInputRef: RefObject<HTMLInputElement | null>
	coverPreview: string | null
	coverFile: File | null
	coverUrl: string | undefined
	coverCrop: CropMode
	coverRotation: number
	uploading: boolean
	onFileChange: (e: ChangeEvent<HTMLInputElement>) => void
	onRotate: () => void
	onToggleCrop: () => void
	onClear: () => void
}

export function CoverImagePicker({
	fileInputRef,
	coverPreview,
	coverFile,
	coverUrl,
	coverCrop,
	coverRotation,
	uploading,
	onFileChange,
	onRotate,
	onToggleCrop,
	onClear,
}: CoverImagePickerProps) {
	return (
		<div className="space-y-2">
			<label className="block text-[12px] font-semibold text-[var(--c-ink-muted)]">
				Cover Image
			</label>
			<input
				ref={fileInputRef}
				type="file"
				accept="image/*"
				onChange={onFileChange}
				className="hidden"
			/>
			{coverPreview ? (
				<div className="rounded-2xl bg-[var(--c-bg)] p-3 space-y-3">
					<div className="flex items-center justify-center">
						<div
							className={`relative overflow-hidden bg-[var(--c-surface-2)] ${
								coverCrop === 'square' ? 'w-32 h-32 rounded-full' : 'w-full h-36 rounded-xl'
							}`}
						>
							<img
								src={coverPreview}
								alt="Cover preview"
								style={{ transform: `rotate(${coverRotation}deg)` }}
								className="w-full h-full object-cover transition-transform"
							/>
						</div>
					</div>
					<div className="flex items-center justify-between gap-2 flex-wrap">
						<span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--c-ink-body)]">
							{uploading ? (
								<>
									<SpinnerIcon className="w-3.5 h-3.5 text-[var(--c-accent)]" />
									Uploading…
								</>
							) : coverUrl ? (
								<>
									<CheckIcon className="w-3.5 h-3.5 text-[var(--c-accent)]" />
									Ready
								</>
							) : (
								<span className="text-red-400">Upload failed</span>
							)}
						</span>
						<div className="flex items-center gap-1.5">
							{coverFile && (
								<>
									<button
										type="button"
										onClick={onRotate}
										className="px-2.5 py-1 rounded-xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[12px] font-medium text-[var(--c-ink)] cursor-pointer transition"
									>
										Rotate
									</button>
									<button
										type="button"
										onClick={onToggleCrop}
										className="px-2.5 py-1 rounded-xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[12px] font-medium text-[var(--c-accent)] cursor-pointer transition"
									>
										{coverCrop === 'square' ? '1:1' : 'Wide'}
									</button>
								</>
							)}
							<button
								type="button"
								onClick={() => fileInputRef.current?.click()}
								className="px-2.5 py-1 rounded-xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[12px] font-medium text-[var(--c-ink)] cursor-pointer transition"
							>
								Replace
							</button>
							<button
								type="button"
								onClick={onClear}
								className="px-2.5 py-1 rounded-xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] text-[12px] font-medium text-[var(--c-ink-muted)] hover:text-[var(--c-ink)] cursor-pointer transition"
							>
								Remove
							</button>
						</div>
					</div>
				</div>
			) : (
				<button
					type="button"
					onClick={() => fileInputRef.current?.click()}
					className="w-full h-32 rounded-2xl bg-[var(--c-surface-2)] hover:bg-[var(--c-surface-3)] flex flex-col items-center justify-center gap-2 text-[var(--c-ink-muted)] hover:text-[var(--c-ink)] transition cursor-pointer"
				>
					<div className="w-10 h-10 rounded-full bg-[var(--c-bg)] flex items-center justify-center text-[var(--c-accent)]">
						<UploadCloudIcon className="w-5 h-5" />
					</div>
					<div className="text-[13px] font-semibold text-[var(--c-ink)]">Upload cover image</div>
					<div className="text-[11px] text-[var(--c-ink-dim)]">PNG, JPG, or WebP</div>
				</button>
			)}
		</div>
	)
}
