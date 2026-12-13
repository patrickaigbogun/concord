/**
 * Dependency-free client-side .docx reader and document format utilities.
 * Parses ZIP central directory + raw-deflate decompression (DecompressionStream)
 * and extracts structured headings, paragraphs, and list items from word/document.xml.
 */

export interface DocxBlock {
	kind: 'heading' | 'paragraph' | 'list-item'
	level?: number
	text: string
}

export type DocumentFormat =
	| 'pdf'
	| 'docx'
	| 'markdown'
	| 'csv'
	| 'json'
	| 'code'
	| 'text'
	| 'unsupported'

const CODE_EXTENSIONS = new Set([
	'.ts',
	'.tsx',
	'.js',
	'.jsx',
	'.mjs',
	'.cjs',
	'.py',
	'.go',
	'.rs',
	'.ex',
	'.exs',
	'.java',
	'.kt',
	'.swift',
	'.c',
	'.cpp',
	'.h',
	'.hpp',
	'.cs',
	'.rb',
	'.php',
	'.sh',
	'.bash',
	'.zsh',
	'.sql',
	'.yaml',
	'.yml',
	'.toml',
	'.xml',
	'.html',
	'.css',
	'.scss',
])

export function detectDocumentFormat(filename: string, contentType?: string): DocumentFormat {
	const lower = (filename || '').toLowerCase().trim()
	const ct = (contentType || '').toLowerCase().trim()

	if (ct === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf'
	if (
		lower.endsWith('.docx') ||
		ct === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
	) {
		return 'docx'
	}
	if (ct === 'text/markdown' || lower.endsWith('.md') || lower.endsWith('.markdown')) {
		return 'markdown'
	}
	if (ct === 'text/csv' || lower.endsWith('.csv')) return 'csv'
	if (ct === 'application/json' || lower.endsWith('.json')) return 'json'

	const dotIdx = lower.lastIndexOf('.')
	if (dotIdx !== -1 && CODE_EXTENSIONS.has(lower.slice(dotIdx))) {
		return 'code'
	}
	if (ct.startsWith('text/') || lower.endsWith('.txt') || lower.endsWith('.log')) {
		return 'text'
	}
	return 'unsupported'
}

export function formatJsonPretty(raw: string): string {
	try {
		return JSON.stringify(JSON.parse(raw), null, 2)
	} catch {
		return raw
	}
}

export function parseCsvRows(raw: string): string[][] {
	const rows: string[][] = []
	let row: string[] = []
	let field = ''
	let inQuotes = false
	const input = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n')

	for (let i = 0; i < input.length; i++) {
		const ch = input[i]
		if (inQuotes) {
			if (ch === '"') {
				if (input[i + 1] === '"') {
					field += '"'
					i++
				} else {
					inQuotes = false
				}
			} else {
				field += ch
			}
		} else if (ch === '"') {
			inQuotes = true
		} else if (ch === ',') {
			row.push(field)
			field = ''
		} else if (ch === '\n') {
			row.push(field)
			if (row.some((cell) => cell.trim() !== '')) {
				rows.push(row)
			}
			row = []
			field = ''
		} else {
			field += ch
		}
	}

	if (field.length > 0 || row.length > 0) {
		row.push(field)
		if (row.some((cell) => cell.trim() !== '')) {
			rows.push(row)
		}
	}

	return rows
}

const SIG_EOCD = 0x06054b50
const SIG_CDH = 0x02014b50
const SIG_LFH = 0x04034b50

interface ZipEntry {
	name: string
	compressionMethod: number
	compressedSize: number
	localHeaderOffset: number
}

function findZipEntries(bytes: Uint8Array): ZipEntry[] {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	const minEocdOffset = Math.max(0, bytes.byteLength - 65557)
	let eocdOffset = -1

	for (let i = bytes.byteLength - 22; i >= minEocdOffset; i--) {
		if (view.getUint32(i, true) === SIG_EOCD) {
			eocdOffset = i
			break
		}
	}
	if (eocdOffset === -1) {
		throw new Error('Invalid ZIP archive: missing end of central directory')
	}

	const totalEntries = view.getUint16(eocdOffset + 10, true)
	const cdOffset = view.getUint32(eocdOffset + 16, true)
	const decoder = new TextDecoder('utf-8')
	const entries: ZipEntry[] = []

	let offset = cdOffset
	for (let i = 0; i < totalEntries; i++) {
		if (offset + 46 > bytes.byteLength || view.getUint32(offset, true) !== SIG_CDH) {
			break
		}
		const compressionMethod = view.getUint16(offset + 10, true)
		const compressedSize = view.getUint32(offset + 20, true)
		const nameLen = view.getUint16(offset + 28, true)
		const extraLen = view.getUint16(offset + 30, true)
		const commentLen = view.getUint16(offset + 32, true)
		const localHeaderOffset = view.getUint32(offset + 42, true)

		const nameBytes = bytes.subarray(offset + 46, offset + 46 + nameLen)
		const name = decoder.decode(nameBytes)
		entries.push({ name, compressionMethod, compressedSize, localHeaderOffset })

		offset += 46 + nameLen + extraLen + commentLen
	}

	return entries
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
	if (typeof DecompressionStream === 'undefined') {
		throw new Error('DecompressionStream is not supported in this runtime')
	}
	const ds = new DecompressionStream('deflate-raw')
	const writer = ds.writable.getWriter()
	const copy = new Uint8Array(compressed.byteLength)
	copy.set(compressed)
	const writePromise = writer.write(copy).then(() => writer.close())

	const reader = ds.readable.getReader()
	const chunks: Uint8Array[] = []
	let totalLen = 0

	try {
		while (true) {
			const { done, value } = await reader.read()
			if (done) break
			if (value) {
				chunks.push(value)
				totalLen += value.byteLength
			}
		}
		await writePromise
	} finally {
		reader.releaseLock()
	}

	const out = new Uint8Array(totalLen)
	let pos = 0
	for (const chunk of chunks) {
		out.set(chunk, pos)
		pos += chunk.byteLength
	}
	return out
}

async function readZipEntryBytes(bytes: Uint8Array, entry: ZipEntry): Promise<Uint8Array> {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	const lfh = entry.localHeaderOffset
	if (lfh + 30 > bytes.byteLength || view.getUint32(lfh, true) !== SIG_LFH) {
		throw new Error(`Invalid ZIP local header for ${entry.name}`)
	}

	const nameLen = view.getUint16(lfh + 26, true)
	const extraLen = view.getUint16(lfh + 28, true)
	const dataStart = lfh + 30 + nameLen + extraLen
	const dataEnd = dataStart + entry.compressedSize
	if (dataEnd > bytes.byteLength) {
		throw new Error(`Truncated ZIP entry data for ${entry.name}`)
	}

	const payload = bytes.subarray(dataStart, dataEnd)
	if (entry.compressionMethod === 0) {
		return payload
	}
	if (entry.compressionMethod === 8) {
		return inflateRaw(payload)
	}
	throw new Error(`Unsupported ZIP compression method: ${entry.compressionMethod}`)
}

function classifyHeadingStyle(styleVal: string | null): number | null {
	if (!styleVal) return null
	const normalized = styleVal.trim().toLowerCase()
	if (normalized === 'title') return 1
	if (normalized === 'subtitle') return 2
	const match = normalized.match(/^heading\s*([1-6])$/)
	if (match) return Number(match[1])
	return null
}

function decodeXmlEntities(text: string): string {
	return text
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&apos;/g, "'")
		.replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(Number(num)))
		.replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
		.replace(/&amp;/g, '&')
}

function parseDocxXmlWithDomParser(xml: string): DocxBlock[] {
	const parser = new DOMParser()
	const doc = parser.parseFromString(xml, 'application/xml')
	const paragraphs = Array.from(doc.getElementsByTagName('*')).filter(
		(el) => el.localName === 'p'
	)
	const blocks: DocxBlock[] = []

	for (const p of paragraphs) {
		let headingLevel: number | null = null
		let isListItem = false
		const parts: string[] = []

		for (const child of Array.from(p.childNodes)) {
			if (child.nodeType !== 1) continue
			const el = child as Element
			if (el.localName === 'pPr') {
				for (const prop of Array.from(el.childNodes)) {
					if (prop.nodeType !== 1) continue
					const propEl = prop as Element
					if (propEl.localName === 'pStyle') {
						const val =
							propEl.getAttribute('w:val') ??
							propEl.getAttribute('val')
						headingLevel = classifyHeadingStyle(val)
					} else if (propEl.localName === 'numPr') {
						isListItem = true
					}
				}
			}
		}

		const descendants = Array.from(p.getElementsByTagName('*'))
		for (const node of descendants) {
			if (node.localName === 't') {
				parts.push(node.textContent ?? '')
			} else if (node.localName === 'tab') {
				parts.push('\t')
			} else if (node.localName === 'br' || node.localName === 'cr') {
				parts.push('\n')
			}
		}

		const text = parts.join('').replace(/[ \t]+\n/g, '\n').trim()
		if (!text) continue

		if (headingLevel !== null) {
			blocks.push({ kind: 'heading', level: headingLevel, text })
		} else if (isListItem) {
			blocks.push({ kind: 'list-item', text })
		} else {
			blocks.push({ kind: 'paragraph', text })
		}
	}

	return blocks
}

function parseDocxXmlFallback(xml: string): DocxBlock[] {
	const blocks: DocxBlock[] = []
	const pRegex = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g
	let pMatch: RegExpExecArray | null

	while ((pMatch = pRegex.exec(xml)) !== null) {
		const inner = pMatch[1]
		const styleMatch = inner.match(/<w:pStyle\b[^>]*\bw:val="([^"]+)"/)
		const headingLevel = classifyHeadingStyle(styleMatch ? styleMatch[1] : null)
		const isListItem = /<w:numPr\b/.test(inner)

		const tokenRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:(?:br|cr)\b[^>]*\/>/g
		const parts: string[] = []
		let tMatch: RegExpExecArray | null
		while ((tMatch = tokenRegex.exec(inner)) !== null) {
			if (tMatch[1] !== undefined) {
				parts.push(decodeXmlEntities(tMatch[1]))
			} else if (tMatch[0].startsWith('<w:tab')) {
				parts.push('\t')
			} else {
				parts.push('\n')
			}
		}

		const text = parts.join('').replace(/[ \t]+\n/g, '\n').trim()
		if (!text) continue

		if (headingLevel !== null) {
			blocks.push({ kind: 'heading', level: headingLevel, text })
		} else if (isListItem) {
			blocks.push({ kind: 'list-item', text })
		} else {
			blocks.push({ kind: 'paragraph', text })
		}
	}

	return blocks
}

export function parseDocumentXml(xml: string): DocxBlock[] {
	if (typeof DOMParser !== 'undefined') {
		return parseDocxXmlWithDomParser(xml)
	}
	return parseDocxXmlFallback(xml)
}

export async function extractDocxBlocks(buffer: ArrayBuffer): Promise<DocxBlock[]> {
	const bytes = new Uint8Array(buffer)
	const entries = findZipEntries(bytes)
	const docEntry = entries.find(
		(e) => e.name.toLowerCase() === 'word/document.xml'
	)
	if (!docEntry) {
		throw new Error('Invalid .docx file: word/document.xml not found')
	}

	const xmlBytes = await readZipEntryBytes(bytes, docEntry)
	const xml = new TextDecoder('utf-8').decode(xmlBytes)
	return parseDocumentXml(xml)
}
