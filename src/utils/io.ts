/** Accents and stacked marks on letters; not the marks other scripts spell with (a Hindi vowel sign, say) */
const DIACRITICS = /[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]/g;
const MAX_BASE_LENGTH = 80;

/**
 * A file name any file system takes, from a level's name: lowercase letters and digits (of any script, without
 * accents), words joined by underscores
 */
export function toFilename(text: string, ext: string): string {
	const base = [
		...text
			.normalize('NFKD')
			.replace(DIACRITICS, '')
			.normalize('NFC')
			.toLowerCase()
			.replace(/[^\p{L}\p{N}\p{M}.-]+/gu, '_')
			.replace(/^[._-]+/, ''),
	]
		.slice(0, MAX_BASE_LENGTH)
		.join('')
		.replace(/[._-]+$/, '');

	return `${base || 'level'}.${ext}`;
}
