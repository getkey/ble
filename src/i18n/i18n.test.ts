import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getI18n } from 'react-i18next';
import { describe, expect, it } from 'vitest';

import { ammoLabelKeys, hintKeys, materialLabelKeys, toolLabelKeys } from '../aliases';
import { isRtlLanguage, matchLanguage, resolveLanguage, SUPPORTED_LANGUAGES } from './detect';
import { editorI18n, resources } from './index';

function collectSourceFiles(dir: string): string[] {
	const results: string[] = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.name === 'generated' || entry.name === 'i18n') continue;
		const full = join(dir, entry.name);
		if (entry.isDirectory()) {
			results.push(...collectSourceFiles(full));
		} else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.includes('.test.')) {
			results.push(full);
		}
	}
	return results;
}

describe('editor i18n language detection', () => {
	it('matches exact codes, regional variants, and Chinese scripts', () => {
		expect(matchLanguage('fr-CA')).toBe('fr');
		expect(matchLanguage('zh_TW')).toBe('zh-TW');
		expect(matchLanguage('zh-HK')).toBe('zh-TW');
		expect(matchLanguage('zh-Hant')).toBe('zh-TW');
		expect(matchLanguage('zh-CN')).toBe('zh-CN');
		expect(matchLanguage('zh')).toBe('zh-CN');
		expect(matchLanguage('ar-SA')).toBe('ar');
		expect(matchLanguage('xx-YY')).toBeNull();
	});

	it('resolves explicit host language, ?lng= query override, navigator languages, and English fallback', () => {
		expect(resolveLanguage(['en-US'], '?lng=fr', 'de')).toBe('de');
		expect(resolveLanguage(['fr-FR'], '?lng=fr', 'uk')).toBe('en');
		expect(resolveLanguage(['fr-FR'], '?lng=zh-tw')).toBe('zh-TW');
		expect(resolveLanguage(['fr-FR'], '?lng=invalid')).toBe('fr');
		expect(resolveLanguage(['xx-YY'], '')).toBe('en');
		expect(resolveLanguage([], '')).toBe('en');
	});

	it('identifies Arabic as RTL and other locales as LTR', () => {
		expect(isRtlLanguage('ar')).toBe(true);
		expect(isRtlLanguage('ar-EG')).toBe(true);
		expect(isRtlLanguage('en')).toBe(false);
		expect(isRtlLanguage('fr')).toBe(false);
	});
});

describe('editor i18n locale bundles', () => {
	const en = resources.en.translation;
	const enKeys = Object.keys(en).sort();

	it('includes all 9 supported languages with complete non-empty keys and matching interpolation variables', () => {
		const varsOf = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]!).sort();
		expect(SUPPORTED_LANGUAGES).toHaveLength(9);

		for (const lang of SUPPORTED_LANGUAGES) {
			const table = resources[lang].translation;
			expect(Object.keys(table).sort(), `${lang} key set mismatch`).toEqual(enKeys);
			for (const [key, val] of Object.entries(table)) {
				expect(typeof val, `${lang}.${key} must be string`).toBe('string');
				expect(val.trim().length, `${lang}.${key} must be non-empty`).toBeGreaterThan(0);
				expect(val, `${lang}.${key} must not contain raw HTML`).not.toMatch(/<[a-z]+[^>]*>/i);
				expect(varsOf(val), `${lang}.${key} interpolation vars mismatch`).toEqual(varsOf(en[key]!));
			}
		}
	});

	it('translates synchronously via isolated editorI18n instance', () => {
		expect(editorI18n.t('undo', { lng: 'en' })).toBe('Undo');
		expect(editorI18n.t('undo', { lng: 'fr' })).toBe('Annuler');
		expect(editorI18n.t('undo', { lng: 'ar' })).toBe('تراجع');
	});

	it('does not overwrite react-i18next global default instance', () => {
		expect(getI18n()).not.toBe(editorI18n);
	});

	it('defines every translation key referenced in src/', () => {
		const srcRoot = join(import.meta.dirname, '..');
		const files = collectSourceFiles(srcRoot);
		const usedKeys = new Set<string>([
			...Object.values(toolLabelKeys),
			...Object.values(materialLabelKeys),
			...Object.values(hintKeys),
			...Object.values(ammoLabelKeys),
			'align_left',
			'align_center',
			'align_right',
			'align_justify',
		]);
		for (const file of files) {
			const content = readFileSync(file, 'utf8');
			for (const match of content.matchAll(/(?:\beditorI18n\.|\b)t\(\s*'([a-zA-Z0-9_]+)'/gm)) {
				usedKeys.add(match[1]!);
			}
		}
		expect(usedKeys.size).toBe(enKeys.length);
		for (const key of usedKeys) {
			expect(en[key], `missing translation key referenced in code: ${key}`).toBeDefined();
		}
	});
});
