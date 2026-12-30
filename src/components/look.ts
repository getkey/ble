import type { Graphics } from 'pixi.js';

import { lineWidth, selectColor } from '../config';
import { getLineColor, getStrokeColor } from '../utils/color';

/** The colours the level is drawn in, by block type */
export const materialColors = {
	deadly: 0xff0000, // red
	breakable: 0x8000ff, // purple
	normal: 0xffffff, // white
	ice: 0x00ffff, // cyan
	bouncy: 0xff9900, // orange
} as const;

/** The handles to move corners by, in screen pixels */
export const cornerRadius = 7;
/** pink, like everything about the selection */
export const cornerColor = selectColor;

const looks = new Map<number, { fill: number; line: number }>();

/** Fills and outlines the last path as the game does: dark inside, bright around. The grid shows through a little. */
export function drawMaterial(g: Graphics, color: number): void {
	let look = looks.get(color);
	if (!look) {
		look = { fill: getStrokeColor(color), line: getLineColor(color) };
		looks.set(color, look);
	}
	g.fill({ color: look.fill, alpha: 0.85 }).stroke({ width: lineWidth, color: look.line, alignment: 1 });
}
