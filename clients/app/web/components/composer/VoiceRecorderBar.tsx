import { formatVoiceSeconds } from '../../../lib/useVoiceRecorder'
import { VoiceBroadcastSendIcon } from './SendIcons'

interface VoiceRecorderBarProps {
	voiceUploading: boolean
	voiceSeconds: number
	voiceLevelBars: number[]
	onCancelVoice: () => void
	onStopAndSendVoice: () => void
}

export function VoiceRecorderBar({
	voiceUploading,
	voiceSeconds,
	voiceLevelBars,
	onCancelVoice,
	onStopAndSendVoice,
}: VoiceRecorderBarProps) {
	return (
		<div className="max-w-2xl mx-auto flex items-center gap-1.5 w-full">
			<button
				type="button"
				onClick={onCancelVoice}
				disabled={voiceUploading}
				aria-label="Cancel voice recording"
				title="Cancel recording"
				className="w-10 h-10 rounded-full bg-[var(--c-coffee)] text-[var(--c-ink-body)] hover:bg-red-500/20 hover:text-red-300 disabled:opacity-50 flex items-center justify-center transition cursor-pointer shrink-0"
			>
				<svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
					<path d="M18 6L6 18" />
					<path d="M6 6l12 12" />
				</svg>
			</button>

			<div className="flex-1 min-w-0 h-10 rounded-full bg-[var(--c-coffee)] px-3 flex items-center gap-2.5">
				<span className="w-2.5 h-2.5 rounded-full bg-red-400 animate-pulse shrink-0" />
				<span className="text-[13px] font-mono font-semibold text-[var(--c-ink)] tabular-nums shrink-0">
					{voiceUploading ? 'Sending…' : formatVoiceSeconds(voiceSeconds)}
				</span>
				<div className="flex-1 min-w-0 flex items-center justify-between gap-[2px] h-6 overflow-hidden">
					{voiceLevelBars.map((height, idx) => (
						<span
							key={idx}
							className="flex-1 rounded-full bg-[var(--c-accent)]/85 transition-[height] duration-75"
							style={{ height: `${Math.max(18, height)}%` }}
						/>
					))}
				</div>
			</div>

			<button
				type="button"
				onClick={onStopAndSendVoice}
				disabled={voiceUploading}
				aria-label="Stop and send voice note"
				title="Stop and send voice note"
				className="w-10 h-10 rounded-full bg-[var(--c-accent)] text-[var(--c-bg)] hover:bg-[var(--c-accent-hover)] disabled:opacity-50 flex items-center justify-center transition cursor-pointer shrink-0"
			>
				<VoiceBroadcastSendIcon />
			</button>
		</div>
	)
}
