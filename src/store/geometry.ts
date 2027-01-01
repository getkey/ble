import { nanoid } from 'nanoid';
import { Box, Circle, Polygon, Vector } from 'sat';

import { addTypeToBlock } from '../aliases';
import { DEFAULT_VIEW_CENTER, doorHeight, doorWidth, hoppiSize } from '../config';
import { AddType, AmmoType, ballAddTypes, blockAddTypes, BlockType } from '../types/entity';
import type IPoint from '../types/point';
import { boxFromPolygons, pointsAligned } from '../utils/geom';
import { decompose, polygonArea, polygonProblem } from '../utils/level';
import type {
	BallEntity,
	BlockEntity,
	EditorEntity,
	FiniteHoppiParams,
	HoppiEntity,
	PaintEntity,
	PolygonEntity,
	SelectionBox,
	Vertex,
} from './types';

export function isPolygonEntity(entity: EditorEntity): entity is PolygonEntity {
	return entity.kind === 'block' || entity.kind === 'paint';
}

export function isFiniteHoppiParams(params: HoppiEntity['params']): params is FiniteHoppiParams {
	return 'magazine' in params;
}

/** Hoppi's ammo as the editor shows it: infinite of one kind, or a magazine in firing order (first shot first) */
export type HoppiAmmo = { infinite: AmmoType } | { magazine: AmmoType[] };

export function hoppiAmmo(params: HoppiEntity['params']): HoppiAmmo {
	// the level stores the magazine with the next shot last
	return isFiniteHoppiParams(params) ? { magazine: [...params.magazine].reverse() } : { infinite: params.infiniteAmmo };
}

/**
 * A stored magazine (next shot last) without the empty slots after its last shot: clicking them does the same as
 * clicking with no ammo left
 */
export function trimMagazine(magazine: readonly AmmoType[]): AmmoType[] {
	const last = magazine.findIndex((slot) => slot !== AmmoType.empty);
	return last === -1 ? [] : magazine.slice(last);
}

export function entityLabelKey(entity: EditorEntity): string {
	switch (entity.kind) {
		case 'block':
			return 'tool_shape';
		case 'ball':
			return 'tool_circle';
		case 'door':
			return 'entity_door';
		case 'hoppi':
			return 'entity_hoppi';
		case 'text':
			return 'entity_text';
		case 'paint':
			return 'entity_paint';
	}
}

/** Whether the polygon passes the level validator's polygon rules (crates/level `polygon_problem` + at least 3 vertices). */
export function isPolygonValid(vertices: ReadonlyArray<IPoint>): boolean {
	return vertices.length >= 3 && polygonProblem(vertices) === undefined;
}

/**
 * Merges what a vertex drag leaves redundant: coinciding consecutive vertices (keeping `keepIds`, the dragged
 * ones) and the middle point of 3 consecutive collinear ones. Doesn't change the shape (collinear spikes have
 * no area).
 */
export function mergeRedundantVerticesInPlace(vertices: Vertex[], keepIds?: ReadonlySet<string>): void {
	cleanSuperposedVerticesInPlace(vertices, keepIds);
	cleanAlignedVerticesInPlace(vertices);
}

/**
 * isPolygonValid, but counting redundant vertices as already merged (mergeRedundantVerticesInPlace): a drag
 * that drops a vertex on its neighbour or lines points up is merged on release, so the shape is fine meanwhile.
 */
export function isPolygonValidAfterMerge(vertices: ReadonlyArray<Vertex>, keepIds?: ReadonlySet<string>): boolean {
	const merged = vertices.map((v) => ({ ...v }));
	mergeRedundantVerticesInPlace(merged, keepIds);
	return isPolygonValid(merged);
}

function orientation(a: IPoint, b: IPoint, c: IPoint): number {
	return Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
}

function onSegment(a: IPoint, b: IPoint, p: IPoint): boolean {
	return Math.min(a.x, b.x) <= p.x && p.x <= Math.max(a.x, b.x) && Math.min(a.y, b.y) <= p.y && p.y <= Math.max(a.y, b.y);
}

/** Whether segments ab and cd intersect, touching included. */
export function segmentsIntersect(a: IPoint, b: IPoint, c: IPoint, d: IPoint): boolean {
	const o1 = orientation(a, b, c);
	const o2 = orientation(a, b, d);
	const o3 = orientation(c, d, a);
	const o4 = orientation(c, d, b);
	if (o1 !== o2 && o3 !== o4) return true;
	return (o1 === 0 && onSegment(a, b, c))
		|| (o2 === 0 && onSegment(a, b, d))
		|| (o3 === 0 && onSegment(c, d, a))
		|| (o4 === 0 && onSegment(c, d, b));
}

/**
 * Whether the polygon being drawn is acceptable *as an open path*: every edge except the closing one (from the
 * anchor, the last drawn point, to its successor) is checked. Points must be distinct, consecutive edges can't
 * be collinear (no straight continuation or backtracking, which the validator would refuse), and non-adjacent
 * edges can't touch. Whether the closed shape is valid is only required when the drawing is finished.
 */
export function isOpenPathAcceptable(vertices: ReadonlyArray<Vertex>, anchorId: string | null): boolean {
	const n = vertices.length;
	if (n === 0) return false;
	for (let i = 0; i < n; i += 1) {
		for (let j = i + 1; j < n; j += 1) {
			if (vertices[i]!.x === vertices[j]!.x && vertices[i]!.y === vertices[j]!.y) return false;
		}
	}
	// the open path runs from the anchor's successor around to the anchor
	const anchorIndex = Math.max(0, vertices.findIndex((v) => v.id === anchorId));
	const path = Array.from({ length: n }, (_, k) => vertices[(anchorIndex + 1 + k) % n]!);
	for (let i = 1; i < n - 1; i += 1) {
		if (orientation(path[i - 1]!, path[i]!, path[i + 1]!) === 0) return false;
	}
	for (let i = 0; i < n - 1; i += 1) {
		for (let j = i + 2; j < n - 1; j += 1) {
			if (segmentsIntersect(path[i]!, path[i + 1]!, path[j]!, path[j + 1]!)) return false;
		}
	}
	return true;
}


export function verticesAsSatPolygons(vertices: ReadonlyArray<IPoint>): Polygon[] {
	return decompose(vertices).map((piece) => new Polygon(
		new Vector(),
		piece.map(({ x, y }) => new Vector(x, y)),
	));
}

export function entityAsSat(entity: EditorEntity): { kind: 'circle'; circle: Circle } | { kind: 'polygons'; polygons: Polygon[] } {
	switch (entity.kind) {
		case 'ball':
			return {
				kind: 'circle',
				circle: new Circle(new Vector(entity.params.x, entity.params.y), entity.params.radius),
			};
		case 'block':
		case 'paint':
			return {
				kind: 'polygons',
				polygons: verticesAsSatPolygons(entity.params.vertices),
			};
		case 'door': {
			const { x, y, angle } = entity.params;
			return {
				kind: 'polygons',
				polygons: [
					new Box(new Vector(x - doorWidth / 2, y - doorHeight / 2), doorWidth, doorHeight)
						.toPolygon()
						.translate(-doorWidth / 2, -doorHeight / 2)
						.rotate(angle)
						.translate(doorWidth / 2, doorHeight / 2),
				],
			};
		}
		case 'hoppi': {
			const { x, y, angle } = entity.params;
			return {
				kind: 'polygons',
				polygons: [
					new Box(new Vector(x - hoppiSize / 2, y - hoppiSize / 2), hoppiSize, hoppiSize)
						.toPolygon()
						.translate(-hoppiSize / 2, -hoppiSize / 2)
						.rotate(angle)
						.translate(hoppiSize / 2, hoppiSize / 2),
				],
			};
		}
		case 'text': {
			const { x, y, angle, copy, fontSize, anchor } = entity.params;
			const splitted = (copy.en ?? '').split('\n');
			const rows = splitted.length;
			const cols = splitted.reduce((acc, line) => Math.max(acc, line.length), 0);
			const width = cols * fontSize;
			const height = rows * fontSize;
			return {
				kind: 'polygons',
				polygons: [
					// the box's points, placed around the text's position as its anchor says, turn around that position
					new Box(new Vector(x, y), width, height)
						.toPolygon()
						.translate(-width * (anchor?.x ?? 0.5), -height * (anchor?.y ?? 0.5))
						.rotate(angle),
				],
			};
		}
	}
}

export function entityAsAabb(entity: EditorEntity): Box {
	// a polygon's box comes straight from its vertices: no convex decomposition (this runs on every drag frame)
	if (isPolygonEntity(entity)) {
		let minX = Infinity;
		let minY = Infinity;
		let maxX = -Infinity;
		let maxY = -Infinity;
		for (const { x, y } of entity.params.vertices) {
			minX = Math.min(minX, x);
			minY = Math.min(minY, y);
			maxX = Math.max(maxX, x);
			maxY = Math.max(maxY, y);
		}
		return new Box(new Vector(minX, minY), maxX - minX, maxY - minY);
	}
	const sat = entityAsSat(entity);
	if (sat.kind === 'circle') {
		return sat.circle.getAABBAsBox();
	}
	return boxFromPolygons(sat.polygons);
}

/** Moves an entity (all its vertices, or its position) by (dx, dy); works on Immer drafts too. */
export function translateEntityInPlace(entity: EditorEntity, dx: number, dy: number): void {
	if (isPolygonEntity(entity)) {
		for (const vertex of entity.params.vertices) {
			vertex.x += dx;
			vertex.y += dy;
		}
	} else {
		entity.params.x += dx;
		entity.params.y += dy;
	}
}

export function boxCenter(box: Box): IPoint {
	return { x: box.pos.x + box.w / 2, y: box.pos.y + box.h / 2 };
}

export function selectionAsAabb(entities: ReadonlyArray<EditorEntity>): Box {
	const { topLeft, bottomRight } = entities
		.map(entityAsAabb)
		.reduce(
			({ topLeft: tl, bottomRight: br }, box) => ({
				topLeft: {
					x: Math.min(tl.x, box.pos.x),
					y: Math.min(tl.y, box.pos.y),
				},
				bottomRight: {
					x: Math.max(br.x, box.pos.x + box.w),
					y: Math.max(br.y, box.pos.y + box.h),
				},
			}),
			{
				topLeft: { x: Infinity, y: Infinity },
				bottomRight: { x: -Infinity, y: -Infinity },
			},
		);

	return new Box(new Vector(topLeft.x, topLeft.y), bottomRight.x - topLeft.x, bottomRight.y - topLeft.y);
}

/**
 * The entities moved so that their bounding box's top-left corner lands near (0,0): in [0, cell) on a grid (moved by
 * whole cells, so they stay on it), or in [0, 1) without one. Far coordinates cost precision in the game's physics.
 * Returns copies of the moved entities, and how far they moved.
 */
export function normalizedEntities(
	entities: ReadonlyArray<EditorEntity>,
	gridCellSize: number,
): { entities: EditorEntity[]; offset: IPoint } {
	if (entities.length === 0) return { entities: [], offset: { x: 0, y: 0 } };
	const { pos } = selectionAsAabb(entities);
	const step = gridCellSize > 0 ? gridCellSize : 1;
	const dx = -Math.floor(pos.x / step) * step;
	const dy = -Math.floor(pos.y / step) * step;
	if (dx === 0 && dy === 0) return { entities: [...entities], offset: { x: 0, y: 0 } };
	const moved = entities.map((entity) => {
		const copy = structuredClone(entity);
		translateEntityInPlace(copy, dx, dy);
		return copy;
	});
	return { entities: moved, offset: { x: dx, y: dy } };
}

/** Where to centre the view on a freshly loaded level: its first Hoppi, else the default */
export function viewCenterFor(entities: ReadonlyArray<EditorEntity>): IPoint {
	const hoppi = entities.find((entity) => entity.kind === 'hoppi');
	return hoppi ? { x: hoppi.params.x, y: hoppi.params.y } : { ...DEFAULT_VIEW_CENTER };
}

/** The rectangle between two opposite corners, whichever way it was dragged (Pixi draws nothing with a negative size) */
export function rectBetween(a: IPoint, b: IPoint): { x: number; y: number; width: number; height: number } {
	return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

export function selectionBoxAsSat(selectionBox: SelectionBox | null): Polygon | Vector {
	if (selectionBox === null) {
		return new Vector(Infinity, Infinity);
	}
	if (selectionBox.start.x === selectionBox.end.x && selectionBox.start.y === selectionBox.end.y) {
		return new Vector(selectionBox.start.x, selectionBox.start.y);
	}
	const { x, y, width, height } = rectBetween(selectionBox.start, selectionBox.end);
	return new Box(new Vector(x, y), width, height).toPolygon();
}

/** Moves `from` so that it ends up before what was at `to` (an insertion point, 0..length) */
export function moveSlot<T>(slots: readonly T[], from: number, to: number): T[] {
	const next = [...slots];
	const [slot] = next.splice(from, 1);
	next.splice(to > from ? to - 1 : to, 0, slot!);
	return next;
}

/**
 * Inserts a vertex right after `afterId` (between it and its successor, like a pen tool continuing from it).
 * Appends at the end when `afterId` is missing or no longer exists.
 */
export function insertVertexAfter(vertices: Vertex[], afterId: string | null | undefined, vertex: Vertex): void {
	const index = afterId ? vertices.findIndex((v) => v.id === afterId) : -1;
	if (index === -1) {
		vertices.push(vertex);
	} else {
		vertices.splice(index + 1, 0, vertex);
	}
}

/**
 * The vertex new points are inserted after: the stored anchor if it still exists, else the single selected
 * vertex of this polygon, else its last vertex.
 */
export function resolveDrawAnchor(
	vertices: ReadonlyArray<Vertex>,
	anchorId: string | null,
	vertexSelectionIds: ReadonlyArray<string>,
): string | null {
	if (anchorId !== null && vertices.some((v) => v.id === anchorId)) return anchorId;
	const selected = vertices.filter((v) => vertexSelectionIds.includes(v.id));
	if (selected.length === 1) return selected[0]!.id;
	return vertices.at(-1)?.id ?? null;
}

/**
 * The drawing's vertices after placing `vertex` after `anchorId`, or null if the open path would be invalid.
 * A point that continues the previous edge in a straight line merges the now useless point in between
 * (the validator refuses 3 collinear consecutive points); doubling back along the edge stays refused.
 */
export function placeInDrawing(vertices: ReadonlyArray<Vertex>, anchorId: string | null, vertex: Vertex): Vertex[] | null {
	const candidate = vertices.map((v) => ({ ...v }));
	insertVertexAfter(candidate, anchorId, { ...vertex });
	const n = candidate.length;
	if (n >= 3) {
		const index = candidate.findIndex((v) => v.id === vertex.id);
		const previous = candidate[(index - 1 + n) % n]!;
		const beforePrevious = candidate[(index - 2 + n) % n]!;
		const straight = orientation(beforePrevious, previous, vertex) === 0
			&& (previous.x - beforePrevious.x) * (vertex.x - previous.x) + (previous.y - beforePrevious.y) * (vertex.y - previous.y) > 0;
		if (straight) candidate.splice((index - 1 + n) % n, 1);
	}
	return isOpenPathAcceptable(candidate, vertex.id) ? candidate : null;
}

/**
 * The drawing as it will be committed: closing it can make points collinear (the last point continuing
 * straight into the first edge, for example); those are merged like when deselecting.
 */
export function closedDrawing(vertices: ReadonlyArray<Vertex>): Vertex[] {
	const closed = vertices.map((v) => ({ ...v }));
	cleanAlignedVerticesInPlace(closed);
	return closed;
}

/** The vertices the polygon would have with `pos` inserted after `afterId` (doesn't modify `vertices`). */
export function verticesWithInserted(
	vertices: ReadonlyArray<Vertex>,
	afterId: string | null,
	pos: IPoint,
	id = '__candidate__',
): Vertex[] {
	const copy = vertices.map((v) => ({ ...v }));
	insertVertexAfter(copy, afterId, { id, x: pos.x, y: pos.y });
	return copy;
}

export function cleanSuperposedVerticesInPlace(vertices: Vertex[], protectedIds?: ReadonlySet<string>): void {
	for (let i = 0; vertices.length > 1 && i < vertices.length;) {
		const current = vertices[i]!;
		const nextIndex = (i + 1) % vertices.length;
		const next = vertices[nextIndex]!;
		if (current.x === next.x && current.y === next.y) {
			if (protectedIds?.has(current.id)) {
				vertices.splice(nextIndex, 1);
			} else {
				vertices.splice(i, 1);
			}
		} else {
			i += 1;
		}
	}
}

export function cleanAlignedVerticesInPlace(vertices: Vertex[]): void {
	for (let i = 0; vertices.length > 2 && i < vertices.length;) {
		const current = vertices[i]!;
		const nextIndex = (i + 1) % vertices.length;
		const laterIndex = (i + 2) % vertices.length;
		if (pointsAligned(current, vertices[nextIndex]!, vertices[laterIndex]!)) {
			vertices.splice(nextIndex, 1);
		} else {
			i += 1;
		}
	}
}

/**
 * Merges redundant vertices (polygons from imported levels can have some), and tells whether a polygon is left.
 * The editor's own edits never leave any: see mergeRedundantVertices.
 */
export function cleanPolygonInPlace(vertices: Vertex[]): boolean {
	mergeRedundantVerticesInPlace(vertices);
	return vertices.length >= 3 && polygonArea(vertices) > 0;
}

export function createDefaultEntity(addType: AddType, pos: IPoint, gridCellSize: number): EditorEntity {
	if (addType === AddType.endpoint) {
		return {
			id: nanoid(),
			kind: 'door',
			type: 'endpoint',
			params: {
				isStatic: true,
				angle: 0,
				x: pos.x,
				y: pos.y,
				rightFacing: false,
			},
		};
	}
	if (addType === AddType.player) {
		return {
			id: nanoid(),
			kind: 'hoppi',
			type: 'player',
			params: {
				isStatic: false,
				angle: 0,
				x: pos.x,
				y: pos.y,
				infiniteAmmo: AmmoType.bullet,
			},
		};
	}
	if (addType === AddType.text) {
		return {
			id: nanoid(),
			kind: 'text',
			type: 'text',
			params: {
				angle: 0,
				x: pos.x,
				y: pos.y,
				copy: { en: 'Some text\nand a new line' },
				anchor: { x: 0.5, y: 0.5 },
				align: 'left',
				fontSize: 16,
				fillColor: 0xffffff,
				opacity: 1,
			},
		};
	}
	if (addType === AddType.paint) {
		const entity: PaintEntity = {
			id: nanoid(),
			kind: 'paint',
			type: 'paint',
			params: {
				fillColor: 0xffffff,
				opacity: 1,
				vertices: [{ id: nanoid(), x: pos.x, y: pos.y }],
			},
		};
		return entity;
	}
	if (blockAddTypes.includes(addType)) {
		const entity: BlockEntity = {
			id: nanoid(),
			kind: 'block',
			type: addTypeToBlock[addType as keyof typeof addTypeToBlock],
			params: {
				isStatic: true,
				vertices: [{ id: nanoid(), x: pos.x, y: pos.y }],
			},
		};
		return entity;
	}
	if (ballAddTypes.includes(addType)) {
		const entity: BallEntity = {
			id: nanoid(),
			kind: 'ball',
			type: addTypeToBlock[addType as keyof typeof addTypeToBlock],
			params: {
				isStatic: true,
				x: pos.x,
				y: pos.y,
				radius: Math.max(1, gridCellSize / 2),
			},
		};
		return entity;
	}
	throw new Error(`Invalid addType: ${addType}`);
}
