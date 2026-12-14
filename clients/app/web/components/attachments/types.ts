export interface DeviceGalleryItem {
	id: string
	file: File
	previewUrl: string
	kind: 'image' | 'video'
}

export type CropMode = 'original' | 'square'

export interface StagedAttachment {
	id: string
	file: File
	previewUrl: string
	kind: 'image' | 'video' | 'doc'
	rotation: number
	cropMode: CropMode
	isPdf?: boolean
	textPreview?: string
}

export type NativePermState = 'checking' | 'granted' | 'denied'
