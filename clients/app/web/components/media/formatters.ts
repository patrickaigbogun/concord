import type { FileAsset } from '../../../lib/types'

export function formatDuration(sec: number): string {
	if (!Number.isFinite(sec) || sec < 0) return '0:00'
	const total = Math.floor(sec)
	const m = Math.floor(total / 60)
	const s = total % 60
	return `${m}:${s.toString().padStart(2, '0')}`
}

export function formatBytes(bytes: number): string {
	if (!bytes || bytes <= 0) return ''
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function getDocTypeLabel(filename: string, contentType?: string): { ext: string; accent: string } {
	const lower = (filename || '').toLowerCase()
	const ct = (contentType || '').toLowerCase()
	if (lower.endsWith('.pdf') || ct.includes('pdf')) return { ext: 'PDF', accent: 'var(--c-accent)' }
	if (lower.endsWith('.doc') || lower.endsWith('.docx') || ct.includes('wordprocessingml')) {
		return { ext: lower.endsWith('.docx') ? 'DOCX' : 'DOC', accent: 'var(--c-accent)' }
	}
	if (lower.endsWith('.xls') || lower.endsWith('.xlsx') || lower.endsWith('.csv') || ct === 'text/csv') {
		return { ext: lower.endsWith('.csv') ? 'CSV' : 'XLS', accent: 'var(--c-accent)' }
	}
	if (lower.endsWith('.ppt') || lower.endsWith('.pptx')) return { ext: 'PPT', accent: 'var(--c-accent)' }
	if (lower.endsWith('.json') || ct === 'application/json') return { ext: 'JSON', accent: 'var(--c-accent)' }
	if (lower.endsWith('.md') || lower.endsWith('.markdown') || ct === 'text/markdown') {
		return { ext: 'MD', accent: 'var(--c-accent)' }
	}
	if (lower.endsWith('.txt') || ct === 'text/plain') return { ext: 'TXT', accent: 'var(--c-accent)' }
	const parts = lower.split('.')
	const ext = parts.length > 1 ? parts[parts.length - 1].slice(0, 4).toUpperCase() : 'FILE'
	return { ext, accent: 'var(--c-accent)' }
}

export function friendlyFormatLabel(doc: FileAsset): string {
	const name = (doc.filename || '').toLowerCase()
	const ct = (doc.contentType || '').toLowerCase()

	if (ct === 'application/pdf' || name.endsWith('.pdf')) return 'PDF Document'
	if (name.endsWith('.docx') || ct.includes('wordprocessingml')) return 'Word Document'
	if (name.endsWith('.doc')) return 'Word Document'
	if (ct === 'text/markdown' || name.endsWith('.md') || name.endsWith('.markdown')) return 'Markdown'
	if (name.endsWith('.ts') || name.endsWith('.tsx') || ct.includes('typescript')) return 'TypeScript'
	if (name.endsWith('.js') || name.endsWith('.jsx') || ct.includes('javascript')) return 'JavaScript'
	if (name.endsWith('.json') || ct === 'application/json') return 'JSON'
	if (name.endsWith('.py')) return 'Python'
	if (name.endsWith('.go')) return 'Go'
	if (name.endsWith('.rs')) return 'Rust'
	if (name.endsWith('.ex') || name.endsWith('.exs')) return 'Elixir'
	if (name.endsWith('.csv') || ct === 'text/csv') return 'CSV Spreadsheet'
	if (name.endsWith('.txt') || ct === 'text/plain') return 'Plain Text'
	if (name.endsWith('.html') || name.endsWith('.css')) return 'Web File'
	return 'Document'
}

export function shortFormatBadge(doc: FileAsset): string {
	return getDocTypeLabel(doc.filename, doc.contentType).ext
}
