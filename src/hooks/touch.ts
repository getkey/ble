/** Small decisions of the pointer and key rules, apart from the store */

import { isPolygonEntity } from '../store/geometry';
import type { EditorEntity, Vertex } from '../store/types';
import type IPoint from '../types/point';
import { TOOLS, TOOL_KEYS, type Tool } from '../types/tool';

export type Corner = { entityId: string; vertex: Vertex; distance: number };

/** The corner nearest to `point`, if any is within `maxDistance` */
export function nearestCorner(
	shapes: Iterable<{ entityId: string; vertices: ReadonlyArray<Vertex> }>,
	point: IPoint,
	maxDistance: number,
): Corner | null {
	let nearest: Corner | null = null;
	for (const { entityId, vertices } of shapes) {
		for (const vertex of vertices) {
			const distance = Math.hypot(vertex.x - point.x, vertex.y - point.y);
			// the last of equals: it's drawn on top
			if (distance <= (nearest?.distance ?? maxDistance)) nearest = { entityId, vertex, distance };
		}
	}
	return nearest;
}

export function cornersOf(entities: ReadonlyArray<EditorEntity>): Array<{ entityId: string; vertices: ReadonlyArray<Vertex> }> {
	return entities.flatMap((entity) => (isPolygonEntity(entity) ? [{ entityId: entity.id, vertices: entity.params.vertices }] : []));
}

/**
 * How far around its corners a finger inside a shape still takes them: less on a small shape, or its middle would be
 * all corners and the shape couldn't be moved
 */
export function reachInside(vertices: ReadonlyArray<Vertex>, reach: number): number {
	const xs = vertices.map((v) => v.x);
	const ys = vertices.map((v) => v.y);
	const side = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
	return Math.min(reach, side * 0.3);
}

/** The tool a key picks: by its letter, or by where it is on a keyboard without Latin letters */
export function toolForKey({ key, code }: { key: string; code: string }): Tool | null {
	const letter = /^[a-z]$/i.test(key)
		? key.toLowerCase()
		: key.length === 1 && key.charCodeAt(0) > 0x7f ? /^Key([A-Z])$/.exec(code)?.[1]?.toLowerCase() : undefined;
	return TOOLS.find((tool) => TOOL_KEYS[tool] === letter) ?? null;
}
