// Pure language detection for ble (standalone ?lng=/navigator.languages + optional host language prop).

export const SUPPORTED_LANGUAGES = [
	'ar',
	'de',
	'en',
	'es',
	'fr',
	'pt',
	'ru',
	'zh-CN',
	'zh-TW',
] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

const LOWER_TO_SUPPORTED = new Map<string, SupportedLanguage>(
	SUPPORTED_LANGUAGES.map((code) => [code.toLowerCase(), code]),
);

const TRADITIONAL_CHINESE_REGIONS = new Set(['tw', 'hk', 'mo', 'hant']);

export function matchLanguage(raw: string): SupportedLanguage | null {
	const cleaned = raw.trim().toLowerCase().replace(/_/g, '-');
	if (!cleaned) return null;

	const exact = LOWER_TO_SUPPORTED.get(cleaned);
	if (exact) return exact;

	const parts = cleaned.split('-');
	const base = parts[0]!;
	if (base === 'zh') {
		const isTraditional = parts.slice(1).some((part) => TRADITIONAL_CHINESE_REGIONS.has(part));
		return isTraditional ? 'zh-TW' : 'zh-CN';
	}

	return LOWER_TO_SUPPORTED.get(base) ?? null;
}

export function resolveLanguage(
	navigatorLanguages: readonly string[] = typeof navigator !== 'undefined' ? (navigator.languages ?? []) : [],
	search: string = typeof window !== 'undefined' ? window.location.search : '',
	explicitLanguage?: string,
): SupportedLanguage {
	if (explicitLanguage) {
		return matchLanguage(explicitLanguage) ?? 'en';
	}

	if (search) {
		const override = new URLSearchParams(search).get('lng');
		if (override) {
			const matched = matchLanguage(override);
			if (matched) return matched;
		}
	}

	for (const candidate of navigatorLanguages) {
		const matched = matchLanguage(candidate);
		if (matched) return matched;
	}

	return 'en';
}

export function isRtlLanguage(lang: string): boolean {
	return lang.toLowerCase().split('-')[0] === 'ar';
}
