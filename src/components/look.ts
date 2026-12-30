import { lab } from 'd3-color';
import type { Graphics } from 'pixi.js';

import { darkSlateGray, lineWidth } from '../config';
import type { EditorEntity } from '../store/types';
import { getLineColor, getStrokeColor, hexToString } from '../utils/color';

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

const corners = new Map<number, { fill: number; stroke: number }>();

/** A shape's handles have the colour of its outline, with a ring that stands out from it */
export function cornerLook(entity: EditorEntity | undefined): { fill: number; stroke: number } {
	let color = 0xffffff;
	if (entity?.kind === 'block' || entity?.kind === 'ball') color = getLineColor(materialColors[entity.type]);
	else if (entity?.kind === 'paint') color = entity.params.fillColor;
	let look = corners.get(color);
	if (!look) {
		// paint can have any colour, dark ones too
		const isDark = lab(hexToString(color)).l < 40;
		look = { fill: color, stroke: isDark ? 0xffffff : darkSlateGray };
		corners.set(color, look);
	}
	return look;
}
