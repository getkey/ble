import { expect, test } from 'vitest';

import { Tool } from '../types/tool';
import { nearestCorner, reachInside, toolForKey } from './touch';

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
	const square = (size: number) => [[0, 0], [size, 0], [size, size], [0, size]].map(([x, y], i) => ({ id: String(i), x: x!, y: y! }));
	expect(reachInside(square(300), 22)).toBe(22);
	expect(reachInside(square(30), 22)).toBe(9);
});

test('letters pick tools, wherever they are on the keyboard', () => {
	expect(toolForKey({ key: 'v', code: 'KeyV' })).toBe(Tool.select);
	expect(toolForKey({ key: 'B', code: 'KeyB' })).toBe(Tool.block);
	// Dvorak: the letter, not the place
	expect(toolForKey({ key: 'p', code: 'KeyR' })).toBe(Tool.shape);
	expect(toolForKey({ key: 'l', code: 'KeyP' })).toBeNull();
	// Cyrillic and Arabic: the place
	expect(toolForKey({ key: 'з', code: 'KeyP' })).toBe(Tool.shape);
	expect(toolForKey({ key: 'ي', code: 'KeyD' })).toBe(Tool.door);
	expect(toolForKey({ key: 'Enter', code: 'Enter' })).toBeNull();
	expect(toolForKey({ key: '1', code: 'Digit1' })).toBeNull();
});
