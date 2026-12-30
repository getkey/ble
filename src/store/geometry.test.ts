import { describe, expect, it } from 'vitest';
import type { EditorEntity } from './types';
import { entityAsAabb, rectBetween } from './geometry';

function text(anchor: { x: number; y: number }, angle = 0): EditorEntity {
	return {
		id: 't',
		kind: 'text',
		type: 'text',
		// 2 rows of 4 characters at size 10: 40 wide, 20 high
		params: { angle, x: 100, y: 200, copy: { en: 'abcd\nab' }, anchor, align: 'left', fontSize: 10, fillColor: 0xffffff, opacity: 1 },
	} as EditorEntity;
}

function sides(entity: EditorEntity) {
	const box = entityAsAabb(entity);
	return [box.pos.x, box.pos.y, box.pos.x + box.w, box.pos.y + box.h].map((n) => Math.round(n * 1000) / 1000);
}

describe("a text's box", () => {
	it('is centred on its position when anchored in the middle', () => {
		expect(sides(text({ x: 0.5, y: 0.5 }))).toEqual([80, 190, 120, 210]);
	});

	it('starts at its position when anchored top left', () => {
		expect(sides(text({ x: 0, y: 0 }))).toEqual([100, 200, 140, 220]);
	});

	it('ends at its position when anchored bottom right', () => {
		expect(sides(text({ x: 1, y: 1 }))).toEqual([60, 180, 100, 200]);
	});

	it('turns around its position, as the text does', () => {
		// a quarter turn clockwise (y points down): what was right of the position is now below it
		expect(sides(text({ x: 0, y: 0 }, Math.PI / 2))).toEqual([80, 200, 100, 240]);
	});
});

describe('rectBetween', () => {
	it('is the same whichever way it was dragged', () => {
		const rect = { x: -30, y: 10, width: 50, height: 40 };
		for (const [ax, ay, bx, by] of [[-30, 10, 20, 50], [20, 10, -30, 50], [-30, 50, 20, 10], [20, 50, -30, 10]] as const) {
			expect(rectBetween({ x: ax, y: ay }, { x: bx, y: by })).toEqual(rect);
		}
	});
});
