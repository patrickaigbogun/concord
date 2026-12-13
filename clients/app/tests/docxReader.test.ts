import { describe, expect, test } from 'bun:test'
import { deflateRawSync } from 'node:zlib'
import {
	detectDocumentFormat,
	extractDocxBlocks,
	formatJsonPretty,
	parseCsvRows,
} from '../lib/docxReader'

function crc32(data: Uint8Array): number {
	let crc = 0xffffffff
	for (let i = 0; i < data.length; i++) {
		crc ^= data[i]
		for (let bit = 0; bit < 8; bit++) {
			crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
		}
	}
	return (crc ^ 0xffffffff) >>> 0
}

/**
 * Builds a minimal standards-compliant ZIP archive in memory for testing.
 */
function buildZipArchive(
	files: { name: string; content: string; compress?: boolean }[]
): ArrayBuffer {
	const encoder = new TextEncoder()
	const localParts: Uint8Array[] = []
	const centralParts: Uint8Array[] = []
	let offset = 0

	for (const file of files) {
		const nameBytes = encoder.encode(file.name)
		const rawBytes = encoder.encode(file.content)
		const compressed = file.compress ? new Uint8Array(deflateRawSync(rawBytes)) : rawBytes
		const method = file.compress ? 8 : 0
		const crc = crc32(rawBytes)

		const lfh = new Uint8Array(30 + nameBytes.length)
		const lfhView = new DataView(lfh.buffer)
		lfhView.setUint32(0, 0x04034b50, true)
		lfhView.setUint16(4, 20, true)
		lfhView.setUint16(6, 0, true)
		lfhView.setUint16(8, method, true)
		lfhView.setUint32(14, crc, true)
		lfhView.setUint32(18, compressed.length, true)
		lfhView.setUint32(22, rawBytes.length, true)
		lfhView.setUint16(26, nameBytes.length, true)
		lfhView.setUint16(28, 0, true)
		lfh.set(nameBytes, 30)

		localParts.push(lfh, compressed)

		const cdh = new Uint8Array(46 + nameBytes.length)
		const cdhView = new DataView(cdh.buffer)
		cdhView.setUint32(0, 0x02014b50, true)
		cdhView.setUint16(4, 20, true)
		cdhView.setUint16(6, 20, true)
		cdhView.setUint16(8, 0, true)
		cdhView.setUint16(10, method, true)
		cdhView.setUint32(16, crc, true)
		cdhView.setUint32(20, compressed.length, true)
		cdhView.setUint32(24, rawBytes.length, true)
		cdhView.setUint16(28, nameBytes.length, true)
		cdhView.setUint16(30, 0, true)
		cdhView.setUint16(32, 0, true)
		cdhView.setUint32(42, offset, true)
		cdh.set(nameBytes, 46)

		centralParts.push(cdh)
		offset += lfh.length + compressed.length
	}

	const cdOffset = offset
	const cdSize = centralParts.reduce((sum, p) => sum + p.length, 0)

	const eocd = new Uint8Array(22)
	const eocdView = new DataView(eocd.buffer)
	eocdView.setUint32(0, 0x06054b50, true)
	eocdView.setUint16(8, files.length, true)
	eocdView.setUint16(10, files.length, true)
	eocdView.setUint32(12, cdSize, true)
	eocdView.setUint32(16, cdOffset, true)
	eocdView.setUint16(20, 0, true)

	const totalSize = cdOffset + cdSize + eocd.length
	const out = new Uint8Array(totalSize)
	let pos = 0
	for (const part of [...localParts, ...centralParts, eocd]) {
		out.set(part, pos)
		pos += part.length
	}
	return out.buffer
}

const SAMPLE_DOCX_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
      <w:r><w:t>Project Proposal</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t xml:space="preserve">Concord &amp; </w:t></w:r>
      <w:r><w:t>Friends</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading2"/></w:pPr>
      <w:r><w:t>Action Items</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>
      <w:r><w:t>Ship in-app viewer</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>   </w:t></w:r>
    </w:p>
  </w:body>
</w:document>`

describe('docxReader', () => {
	test('extracts headings, paragraphs, and list items from stored (uncompressed) .docx', async () => {
		const buf = buildZipArchive([
			{ name: '[Content_Types].xml', content: '<Types/>', compress: false },
			{ name: 'word/document.xml', content: SAMPLE_DOCX_XML, compress: false },
		])

		const blocks = await extractDocxBlocks(buf)
		expect(blocks).toEqual([
			{ kind: 'heading', level: 1, text: 'Project Proposal' },
			{ kind: 'paragraph', text: 'Concord & Friends' },
			{ kind: 'heading', level: 2, text: 'Action Items' },
			{ kind: 'list-item', text: 'Ship in-app viewer' },
		])
	})

	test('extracts blocks from deflate-compressed .docx', async () => {
		const buf = buildZipArchive([
			{ name: '[Content_Types].xml', content: '<Types/>', compress: true },
			{ name: 'word/document.xml', content: SAMPLE_DOCX_XML, compress: true },
		])

		const blocks = await extractDocxBlocks(buf)
		expect(blocks).toHaveLength(4)
		expect(blocks[0]).toEqual({ kind: 'heading', level: 1, text: 'Project Proposal' })
		expect(blocks[1]).toEqual({ kind: 'paragraph', text: 'Concord & Friends' })
		expect(blocks[3]).toEqual({ kind: 'list-item', text: 'Ship in-app viewer' })
	})

	test('throws cleanly when word/document.xml is missing', async () => {
		const buf = buildZipArchive([{ name: 'readme.txt', content: 'hello', compress: false }])
		await expect(extractDocxBlocks(buf)).rejects.toThrow('word/document.xml not found')
	})

	test('detectDocumentFormat classifies common file extensions and MIME types', () => {
		expect(detectDocumentFormat('brief.pdf')).toBe('pdf')
		expect(detectDocumentFormat('notes.docx')).toBe('docx')
		expect(detectDocumentFormat('README.md')).toBe('markdown')
		expect(detectDocumentFormat('metrics.csv')).toBe('csv')
		expect(detectDocumentFormat('config.json')).toBe('json')
		expect(detectDocumentFormat('index.ts')).toBe('code')
		expect(detectDocumentFormat('notes.txt')).toBe('text')
		expect(detectDocumentFormat('archive.zip')).toBe('unsupported')
	})

	test('parseCsvRows handles quoted fields and commas', () => {
		const rows = parseCsvRows('Name,Role,Notes\n"Ada, L.",Engineer,"Builds ""fast"" tools"\n')
		expect(rows).toEqual([
			['Name', 'Role', 'Notes'],
			['Ada, L.', 'Engineer', 'Builds "fast" tools'],
		])
	})

	test('formatJsonPretty formats valid JSON and returns raw text on invalid JSON', () => {
		expect(formatJsonPretty('{"a":1}')).toBe('{\n  "a": 1\n}')
		expect(formatJsonPretty('not json')).toBe('not json')
	})
})
