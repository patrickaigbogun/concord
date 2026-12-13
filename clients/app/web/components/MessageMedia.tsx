/**
 * Slim media orchestrator re-exporting Concord's atomic media components.
 */

export { VoiceNotePlayer } from './media/AudioVoiceBubble'
export { DocumentMessageCard } from './media/DocumentCard'
export { DocumentViewerModal, type DocumentViewerModalProps } from './media/DocumentViewerModal'
export {
	ImageGroupCard,
	MediaStackCard,
	type StackMediaItem,
} from './media/ImageMediaBubble'
export { LinkPreviewCard, extractFirstUrl } from './media/LinkPreviewCard'
export { VideoPlayer, type VideoPlayerProps } from './media/VideoPlayer'

import { VideoPlayer } from './media/VideoPlayer'

export function VideoMessageCard({ url, filename }: { url: string; filename?: string }) {
	return <VideoPlayer url={url} filename={filename} variant="bubble" />
}
