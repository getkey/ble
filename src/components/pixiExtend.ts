import { extend } from '@pixi/react';
import { BitmapText, Container, Graphics, Text, TilingSprite } from 'pixi.js';

let extended = false;

export function ensurePixiExtended(): void {
	if (extended) return;
	extend({
		BitmapText,
		Container,
		Graphics,
		Text,
		TilingSprite,
	});
	extended = true;
}

ensurePixiExtended();
