/** Picking a tool, drawing rectangles and circles by dragging, duplicating, and showing the whole level */

import { nanoid } from 'nanoid';

import type IPoint from '../types/point';
import { Tool, addTypeFor, type Material } from '../types/tool';
import { snapToGrid } from '../utils/geom';
import { selectAndCleanEntities } from './actions';
import { finishDrawing } from './drawing';
import { MAX_SCALE, MIN_SCALE, addToSelection, setDraftEntity, setEdgeHandle, setMaterial, setPosition, setScale, setTool } from './editorSlice';
import { boxCenter, createDefaultEntity, isPolygonEntity, selectionAsAabb, translateEntityInPlace } from './geometry';
import type { EditorDispatch, EditorRootState } from './index';
import { addEntities, setEntityRadius } from './levelSlice';
import { selectLevel, selectSelectedEntities } from './selectors';

/** How big a click makes circles without a grid: the default grid's cell */
const DEFAULT_CELL = 60;
/** How far a duplicate goes without a grid */
const DUPLICATE_OFFSET = 20;
/** Whole level: the room left around it, and how much a tiny level is blown up at most */
const FIT_MARGIN = 0.85;
const FIT_MAX_SCALE = 2;

/** Picks a tool. A drawing in progress is finished first; while its shape is invalid that's refused (with a toast). */
export function pickTool(tool: Tool) {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		if (getState().editor.draft) {
			dispatch(finishDrawing({ nextTool: tool }));
			return;
		}
		if (tool !== Tool.select) dispatch(selectAndCleanEntities([]));
		dispatch(setTool(tool));
	};
}

/** Picks what the next shape is made of, and the one being drawn. */
export function pickMaterial(material: Material) {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		dispatch(setMaterial(material));
		const { draft, tool } = getState().editor;
		if (!draft?.entity) return;
		const entity = createDefaultEntity(addTypeFor(tool, material), { x: 0, y: 0 }, 0);
		if (isPolygonEntity(entity)) dispatch(setDraftEntity({ ...entity, id: draft.entityId }));
	};
}

export function selectAll() {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		if (getState().editor.draft) return;
		// with the tool that can act on them
		if (getState().editor.tool !== Tool.select) dispatch(setTool(Tool.select));
		dispatch(addToSelection(selectLevel(getState()).entities.map((e) => e.id)));
	};
}

/** The rectangle that dragging from `start` to `end` draws, or null if it's flat */
export function rectangleFrom(start: IPoint, end: IPoint, cell: number): { min: IPoint; max: IPoint } | null {
	const a = snapToGrid(start, cell);
	const b = snapToGrid(end, cell);
	if (a.x === b.x || a.y === b.y) return null;
	return {
		min: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) },
		max: { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y) },
	};
}

export type RadiusTo = { radius: number; angle: number };

/** The radius that puts a circle's edge on `point` (on the grid), and in which direction that is; null at its centre */
export function radiusTo(center: IPoint, point: IPoint, cell: number): RadiusTo | null {
	const edge = snapToGrid(point, cell);
	const [dx, dy] = [edge.x - center.x, edge.y - center.y];
	// hundredths are more than precise enough, and readable in the radius field
	const radius = Math.round(Math.hypot(dx, dy) * 100) / 100;
	return radius > 0 ? { radius, angle: Math.atan2(dy, dx) } : null;
}

/** The circle around `start` with `end` on its edge; a click (no `end`) makes one a cell wide */
export function circleFrom(start: IPoint, end: IPoint | null, cell: number): ({ center: IPoint } & RadiusTo) | null {
	const center = snapToGrid(start, cell);
	if (end === null) return { center, radius: Math.max(1, (cell > 0 ? cell : DEFAULT_CELL) / 2), angle: 0 };
	const edge = radiusTo(center, end, cell);
	return edge && { center, ...edge };
}

/** Drags the edge of a circle to `point` */
export function moveCircleEdge(id: string, point: IPoint) {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		const state = getState();
		const circle = selectLevel(state).entities.find((e) => e.id === id);
		if (circle?.kind !== 'ball') return;
		const edge = radiusTo(circle.params, point, state.editor.gridCellSize);
		if (!edge) return;
		dispatch(setEntityRadius({ id, radius: edge.radius }));
		dispatch(setEdgeHandle({ id, angle: edge.angle }));
	};
}

/** Adds the rectangle or circle dragged from `start` to `end` (world positions), or a clicked circle. The tool stays. */
export function addShape(start: IPoint, end: IPoint | null) {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		const { tool, material, gridCellSize } = getState().editor;
		const entity = createDefaultEntity(addTypeFor(tool, material), start, gridCellSize);
		if (entity.kind === 'ball') {
			const circle = circleFrom(start, end, gridCellSize);
			if (!circle) return;
			Object.assign(entity.params, { ...circle.center, radius: circle.radius });
			dispatch(setEdgeHandle({ id: entity.id, angle: circle.angle }));
		} else if (isPolygonEntity(entity) && end) {
			const corners = rectangleFrom(start, end, gridCellSize);
			if (!corners) return;
			const { min, max } = corners;
			entity.params.vertices = [min, { x: max.x, y: min.y }, max, { x: min.x, y: max.y }].map(({ x, y }) => ({ id: nanoid(), x, y }));
		} else {
			return;
		}
		dispatch(addEntities([entity]));
		dispatch(selectAndCleanEntities([entity.id]));
	};
}

/** Copies the selection one grid cell to the right and up, on top of everything, and selects the copies. */
export function duplicateSelection() {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		const state = getState();
		const { gridCellSize } = state.editor;
		const step = gridCellSize > 0 ? gridCellSize : DUPLICATE_OFFSET;
		const copies = selectSelectedEntities(state).map((entity) => {
			const copy = structuredClone(entity);
			copy.id = nanoid();
			if (isPolygonEntity(copy)) {
				for (const vertex of copy.params.vertices) vertex.id = nanoid();
			}
			translateEntityInPlace(copy, step, -step);
			return copy;
		});
		if (copies.length === 0) return;
		dispatch(addEntities(copies));
		dispatch(selectAndCleanEntities(copies.map((e) => e.id)));
	};
}

/** Zooms and moves the view so that every object is in it. */
export function fitLevel() {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		const state = getState();
		const { entities } = selectLevel(state);
		if (entities.length === 0) return;
		const box = selectionAsAabb(entities);
		const { width, height } = state.editor.renderZone;
		const scale = FIT_MARGIN * Math.min(width / Math.max(box.w, 1), height / Math.max(box.h, 1));
		dispatch(setScale(Math.min(Math.max(scale, MIN_SCALE), MAX_SCALE, FIT_MAX_SCALE)));
		dispatch(setPosition(boxCenter(box)));
	};
}
