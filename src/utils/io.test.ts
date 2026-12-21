import { describe, expect, it } from 'vitest';
import { toFilename } from './io';

describe('toFilename', () => {
	it('lowercases and joins words with underscores', () => {
		expect(toFilename('Mind the Gap', 'json')).toBe('mind_the_gap.json');
	});

	it('keeps dots and dashes inside the name', () => {
		expect(toFilename('A.R.E', 'json')).toBe('a.r.e.json');
		expect(toFilename('Semi-final', 'json')).toBe('semi-final.json');
	});

	it('drops accents and stacked marks, keeping the letters', () => {
		expect(toFilename('Doppelgänger', 'json')).toBe('doppelganger.json');
		expect(toFilename('h\u033fe\u033fl\u0336\u0303l\u0335\u0310_\u0322p\u033fi\u0308t\u0328', 'json')).toBe('hell_pit.json');
	});

	it('keeps letters of other scripts', () => {
		expect(toFilename('Прыжок 2', 'json')).toBe('прыжок_2.json');
		expect(toFilename('한글 레벨', 'json')).toBe('한글_레벨.json');
		expect(toFilename('हिंदी', 'json')).toBe('हिंदी.json');
	});

	it('turns anything a file system could refuse into single underscores', () => {
		expect(toFilename('  What?! / Why: <now>  ', 'json')).toBe('what_why_now.json');
		expect(toFilename('...hidden...', 'json')).toBe('hidden.json');
	});

	it('names a level without a usable name "level"', () => {
		expect(toFilename('', 'json')).toBe('level.json');
		expect(toFilename('???', 'json')).toBe('level.json');
	});

	it('keeps a long name short', () => {
		expect(toFilename('a'.repeat(500), 'json')).toBe(`${'a'.repeat(80)}.json`);
	});
});
