import { expect, test, vi } from 'vitest';

import { insertVertexAtNearestEdge } from './geometry';
import type { Vertex } from './types';

// utils/level loads the wasm level crate, which is not needed for vertex insertion
vi.mock('../utils/level', () => ({
	canBeDecomposed: () => true,
	polygonArea: () => 0,
	polygonIsSimple: () => true,
}));

test('insertVertexAtNearestEdge prefers the segment whose end point is closest on a tie', () => {
	const vertices: Vertex[] = [
		{ id: 'a', x: 0, y: 0 },
		{ id: 'b', x: 10, y: 0 },
		{ id: 'c', x: 10, y: 10 },
		{ id: 'd', x: 0, y: 10 },
	];
	// (0, 0) is on both the segment d->a and the segment a->b; the end point of d->a (a) is closer
	const inserted = insertVertexAtNearestEdge(vertices, { x: 0, y: 0 });
	expect(vertices.indexOf(inserted)).toBe(4);
});
