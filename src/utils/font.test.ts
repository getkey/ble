import { expect, test } from 'vitest';

import ps2pFnt from '../../static/font/ps2p.fnt?raw';
import { isFontSupported } from './font';

test('text is unsupported when it contains a character the bitmap font has no glyph for', () => {
	const chars = Object.fromEntries(
		[...ps2pFnt.matchAll(/<char id="(\d+)"/g)].map((m) => [String.fromCharCode(Number(m[1])), {}]),
	);
	expect(isFontSupported('Level 1 (ok)', { chars })).toBe(true);
	expect(isFontSupported('Hi 😀', { chars })).toBe(false);
});
