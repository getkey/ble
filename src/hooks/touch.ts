/** Small decisions of the pointer and key rules, apart from the store */

import { isPolygonEntity } from '../store/geometry';
import type { EditorEntity, Vertex } from '../store/types';
import type IPoint from '../types/point';
import { TOOLS, TOOL_KEYS, type Tool } from '../types/tool';

export type Corner = { entityId: string; vertex: Vertex; distance: number };

/** What a selected object can be pulled by */
export type Handle = {
	entityId: string;
	/** a corner, the middle of an edge (which gets a corner there), or a point on a circle's edge */
	kind: 'corner' | 'middle' | 'edge';
	/** the corner; for a middle, the corner its edge starts from */
	vertexId: string | null;
	x: number;
	y: number;
};

/** Edges shorter than this (screen pixels) get no handle in their middle: it would crowd their corners' */
const MIN_EDGE = 48;

export function cornerHandles(entity: EditorEntity): Handle[] {
	if (!isPolygonEntity(entity)) return [];
	return entity.params.vertices.map(({ id, x, y }) => ({ entityId: entity.id, kind: 'corner', vertexId: id, x, y }));
}

export function middleHandles(entity: EditorEntity, scale: number): Handle[] {
	if (!isPolygonEntity(entity)) return [];
	const { vertices } = entity.params;
	return vertices.flatMap((from, i): Handle[] => {
		const to = vertices[(i + 1) % vertices.length]!;
		if (Math.hypot(to.x - from.x, to.y - from.y) * scale < MIN_EDGE) return [];
		return [{ entityId: entity.id, kind: 'middle', vertexId: from.id, x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }];
	});
}

export function edgeHandle(entity: EditorEntity, last: { id: string; angle: number } | null): Handle[] {
	if (entity.kind !== 'ball') return [];
	const { x, y, radius } = entity.params;
	const angle = last?.id === entity.id ? last.angle : 0;
	return [{ entityId: entity.id, kind: 'edge', vertexId: null, x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius }];
}

/** The handles shown on the selected objects; the middles only on one alone, where they're easy to tell apart */
export function handlesOf(
	selected: ReadonlyArray<EditorEntity>,
	{ scale, edgeHandle: last }: { scale: number; edgeHandle: { id: string; angle: number } | null },
): Handle[] {
	return selected.flatMap((entity) => [
		...(selected.length === 1 ? middleHandles(entity, scale) : []),
		...edgeHandle(entity, last),
		...cornerHandles(entity),
	]);
}

export function nearestHandle(handles: ReadonlyArray<Handle>, point: IPoint, maxDistance: number): Handle | null {
	let nearest: Handle | null = null;
	let least = maxDistance;
	for (const handle of handles) {
		const distance = Math.hypot(handle.x - point.x, handle.y - point.y);
		if (distance > least) continue;
		least = distance;
		nearest = handle;
	}
	return nearest;
}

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
 * How far from a corner a finger inside an object, or a grid cell, still takes it: less in a small one, or its middle
 * would be all corners, and it couldn't be tapped or moved
 */
export function reachInside({ w, h }: { w: number; h: number }, reach: number): number {
	return Math.min(reach, Math.min(w, h) * 0.3);
}

/** The tool a key picks: by its letter, or by where it is on a keyboard without Latin letters */
export function toolForKey({ key, code }: { key: string; code: string }): Tool | null {
	const letter = /^[a-z]$/i.test(key)
		? key.toLowerCase()
		: key.length === 1 && key.charCodeAt(0) > 0x7f ? /^Key([A-Z])$/.exec(code)?.[1]?.toLowerCase() : undefined;
	return TOOLS.find((tool) => TOOL_KEYS[tool] === letter) ?? null;
}
