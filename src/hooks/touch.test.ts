import { describe, expect, test } from 'vitest';

import { Tool } from '../types/tool';
import type { EditorEntity } from '../store/types';
import { BlockType } from '../types/entity';
import { handlesOf, nearestCorner, nearestHandle, reachInside, toolForKey } from './touch';

test('the nearest corner within reach wins, over all shapes', () => {
	const shapes = [
		{ entityId: 'a', vertices: [{ id: 'a0', x: 0, y: 0 }, { id: 'a1', x: 10, y: 0 }] },
		{ entityId: 'b', vertices: [{ id: 'b0', x: 14, y: 0 }] },
	];
	expect(nearestCorner(shapes, { x: 11, y: 0 }, 22)?.vertex.id).toBe('a1');
	expect(nearestCorner(shapes, { x: 13, y: 0 }, 22)).toMatchObject({ entityId: 'b', distance: 1 });
	expect(nearestCorner(shapes, { x: 40, y: 0 }, 22)).toBeNull();
	expect(nearestCorner([], { x: 0, y: 0 }, 22)).toBeNull();
});

test('inside a small shape, its corners leave the middle free', () => {
	expect(reachInside({ w: 300, h: 300 }, 22)).toBe(22);
	expect(reachInside({ w: 300, h: 30 }, 22)).toBe(9);
});

test('letters pick tools, wherever they are on the keyboard', () => {
	expect(toolForKey({ key: 'v', code: 'KeyV' })).toBe(Tool.select);
	expect(toolForKey({ key: 'S', code: 'KeyS' })).toBe(Tool.shape);
	// Dvorak: the letter, not the place
	expect(toolForKey({ key: 's', code: 'Semicolon' })).toBe(Tool.shape);
	expect(toolForKey({ key: 'o', code: 'KeyS' })).toBeNull();
	// Cyrillic and Arabic: the place
	expect(toolForKey({ key: 'ы', code: 'KeyS' })).toBe(Tool.shape);
	expect(toolForKey({ key: 'ي', code: 'KeyD' })).toBe(Tool.door);
	expect(toolForKey({ key: 'Enter', code: 'Enter' })).toBeNull();
	expect(toolForKey({ key: '1', code: 'Digit1' })).toBeNull();
});

describe('handles', () => {
	const block: EditorEntity = {
		id: 'a', kind: 'block', type: BlockType.normal,
		params: { isStatic: true, vertices: [{ id: 'a0', x: 0, y: 0 }, { id: 'a1', x: 120, y: 0 }, { id: 'a2', x: 120, y: 40 }] },
	};
	const circle: EditorEntity = { id: 'c', kind: 'ball', type: BlockType.normal, params: { isStatic: true, x: 300, y: 0, radius: 60 } };
	const kinds = (...args: Parameters<typeof handlesOf>) => handlesOf(...args).map(({ kind, x, y }) => [kind, x, y]);

	test('a shape alone has its corners and the middles of its long edges', () => {
		expect(kinds([block], { scale: 1, edgeHandle: null })).toEqual([
			['middle', 60, 0], ['middle', 60, 20], ['corner', 0, 0], ['corner', 120, 0], ['corner', 120, 40],
		]);
		expect(kinds([block], { scale: 2, edgeHandle: null }).filter(([kind]) => kind === 'middle')).toHaveLength(3);
		expect(kinds([block], { scale: 0.1, edgeHandle: null }).filter(([kind]) => kind === 'middle')).toHaveLength(0);
	});

	test('with several selected there are no middles', () => {
		expect(kinds([block, circle], { scale: 1, edgeHandle: null }).map(([kind]) => kind)).toEqual(['corner', 'corner', 'corner', 'edge']);
	});

	test('a circle has one on its edge: on the right, or where it was last pulled to', () => {
		expect(kinds([circle], { scale: 1, edgeHandle: { id: 'other', angle: 1 } })).toEqual([['edge', 360, 0]]);
		const [handle] = handlesOf([circle], { scale: 1, edgeHandle: { id: 'c', angle: Math.PI / 2 } });
		expect(handle!.x).toBeCloseTo(300);
		expect(handle!.y).toBeCloseTo(60);
	});

	test('the nearest within reach wins; of two as near, the one drawn on top', () => {
		const handles = handlesOf([block], { scale: 1, edgeHandle: null });
		expect(nearestHandle(handles, { x: 62, y: 3 }, 22)).toMatchObject({ kind: 'middle', vertexId: 'a0' });
		expect(nearestHandle(handles, { x: 118, y: 3 }, 22)).toMatchObject({ kind: 'corner', vertexId: 'a1' });
		expect(nearestHandle(handles, { x: 30, y: -30 }, 22)).toBeNull();
	});
});
