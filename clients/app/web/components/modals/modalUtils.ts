export function slugify(value: string): string {
	return value
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9\s-]/g, '')
		.replace(/\s+/g, '-')
		.replace(/-+/g, '-')
		.replace(/^-|-$/g, '')
}

export function sanitizeTag(value: string): string {
	return value
		.toLowerCase()
		.replace(/^@+/, '')
		.replace(/[^a-z0-9._-]/g, '')
		.slice(0, 32)
}
