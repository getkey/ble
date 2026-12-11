import { Assets, BitmapFont, Cache, bitmapFontXMLStringParser, type Texture } from 'pixi.js';

import ps2pFnt from '../../static/font/ps2p.fnt?raw';
import ps2pPng from '../../static/font/ps2p_0.png';

export const PIXEL_FONT_FAMILY = 'Press Start 2P';
const CACHE_KEY = `${PIXEL_FONT_FAMILY}-bitmap`;

/** Whether every character of `text` has a glyph in `font`. BitmapText silently draws nothing for missing glyphs. */
export function isFontSupported(text: string, font: { chars: Record<string, unknown> }): boolean {
	for (const char of text) {
		if (char === '\n' || char === '\r') continue;
		if (font.chars[char] === undefined) return false;
	}
	return true;
}

/** Whether the loaded editor bitmap font can draw every character of `text`. */
export function editorFontSupports(text: string): boolean {
	const font = Cache.get<BitmapFont>(CACHE_KEY);
	return font !== undefined && isFontSupported(text, font);
}

let loading: Promise<boolean> | undefined;

/** Loads the bundled Press Start 2P bitmap font into Pixi's cache once (reusing it if already loaded by a host app). */
export function loadEditorFont(): Promise<boolean> {
	if (Cache.has(CACHE_KEY)) return Promise.resolve(true);
	loading ??= Assets.load<Texture>(ps2pPng).then(
		(texture) => {
			texture.source.scaleMode = 'nearest';
			if (!Cache.has(CACHE_KEY)) {
				const data = bitmapFontXMLStringParser.parse(ps2pFnt);
				const font = new BitmapFont({ data, textures: [texture] });
				Cache.set(CACHE_KEY, font);
				Cache.set(PIXEL_FONT_FAMILY, font);
			}
			return true;
		},
		(err: unknown) => {
			console.error('Failed to load editor bitmap font', err);
			loading = undefined;
			return false;
		},
	);
	return loading;
}
