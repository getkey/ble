/** Drawing a polygon point by point, and undo/redo (which, while drawing, act on the drawing) */

import { nanoid } from 'nanoid';

import { editorI18n } from '../i18n';
import { EditorMode } from '../types/editor';
import type IPoint from '../types/point';
import type { Tool } from '../types/tool';
import { pointSegmentDistanceSquared } from '../utils/geom';
import { editorToast } from '../utils/toast';
import {
	abandonDraft,
	armDiscard,
	draftPlace,
	draftPop,
	draftRedo,
	restoreAbandonedDraft,
	draftSetAnchor,
	endDraft,
	restoreMode,
	setMode,
	setSelection,
	setTool,
	startDraft,
	type DraftSeed,
	type DrawDraft,
} from './editorSlice';
import {
	closedDrawing,
	isPolygonEntity,
	isPolygonValid,
	placeInDrawing,
	resolveDrawAnchor,
	verticesWithInserted,
} from './geometry';
import { commitPolygon, redo, undo } from './levelSlice';
import type { PolygonEntity, Vertex } from './types';
import type { EditorDispatch, EditorRootState } from './index';
import { selectCanRedo, selectCanUndo, selectDrawTarget, selectLevel } from './selectors';
import { selectAndCleanEntities } from './actions';

/** The drawing in progress, or the one the first addVertex click would start on the selected polygon. */
export function draftOrPending(
	draft: DrawDraft | null,
	target: PolygonEntity | undefined,
	vertexSelectionIds: ReadonlyArray<string>,
): DraftSeed | undefined {
	if (draft) return draft;
	if (!target) return undefined;
	const { vertices } = target.params;
	return {
		entityId: target.id,
		entity: null,
		vertices,
		anchorId: resolveDrawAnchor(vertices, null, vertexSelectionIds)!,
	};
}

export type Placement =
	/** adds a point; `closedValid` is whether the shape would also be valid closed */
	| { kind: 'place'; candidate: Vertex[]; closedValid: boolean }
	/** refused: the drawn path would cross itself, double back or repeat a point */
	| { kind: 'blocked'; candidate: Vertex[] }
	/** on the anchor's successor (the first point of a new polygon): finishes; refused if `closable` is false */
	| { kind: 'close'; vertexId: string; closable: boolean }
	| { kind: 'setAnchor'; vertexId: string }
	| { kind: 'none' };

/** What clicking at `pos` (already snapped) would do to the drawing. */
export function computePlacement(draft: DraftSeed | undefined, pos: IPoint): Placement {
	if (!draft) return { kind: 'none' };
	const { vertices, anchorId } = draft;
	const anchorIndex = vertices.findIndex((v) => v.id === anchorId);
	const hitIndex = vertices.findIndex((v) => v.x === pos.x && v.y === pos.y);
	if (hitIndex !== -1) {
		const hit = vertices[hitIndex]!;
		if (hit.id === anchorId) return { kind: 'none' };
		if (vertices.length >= 3 && hitIndex === (anchorIndex + 1) % vertices.length) {
			return { kind: 'close', vertexId: hit.id, closable: isPolygonValid(closedDrawing(vertices)) };
		}
		return { kind: 'setAnchor', vertexId: hit.id };
	}
	const placed = placeInDrawing(vertices, anchorId, { id: '__candidate__', x: pos.x, y: pos.y });
	if (!placed) return { kind: 'blocked', candidate: verticesWithInserted(vertices, anchorId, pos, '__candidate__') };
	return { kind: 'place', candidate: placed, closedValid: isPolygonValid(closedDrawing(placed)) };
}

export function getPlacement(state: EditorRootState, pos: IPoint): Placement {
	const { editor } = state;
	return computePlacement(draftOrPending(editor.draft, selectDrawTarget(state), editor.vertexSelectionIds), pos);
}

/** Starts drawing into the selected polygon if in addVertex mode and nothing is being drawn yet. */
function ensureDraft() {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		const state = getState();
		if (state.editor.draft || state.editor.mode !== EditorMode.addVertex) return;
		const pending = draftOrPending(null, selectDrawTarget(state), state.editor.vertexSelectionIds);
		if (pending) dispatch(startDraft(pending));
	};
}

/**
 * Double-click on a polygon: selects it and starts editing its vertices (addVertex mode), new points going
 * into the edge nearest to `pos` (world coordinates).
 */
export function startEditingPolygon(entityId: string, pos: IPoint) {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		const entity = selectLevel(getState()).entities.find((e) => e.id === entityId);
		if (!entity || !isPolygonEntity(entity)) return;
		const { vertices } = entity.params;
		let anchor = vertices.at(-1)!;
		let nearest = Infinity;
		vertices.forEach((vertex, i) => {
			const distance = pointSegmentDistanceSquared(vertex, vertices[(i + 1) % vertices.length]!, pos);
			if (distance < nearest) {
				nearest = distance;
				anchor = vertex;
			}
		});
		dispatch(selectAndCleanEntities([entityId]));
		dispatch(setMode(EditorMode.addVertex));
		dispatch(startDraft({ entityId, entity: null, vertices, anchorId: anchor.id }));
	};
}

/**
 * Ends the drawing: commits it if the closed shape is valid, drops it if it has fewer than 3 points, and
 * otherwise refuses (returns false, with a toast) unless `discard` is set. Then on to `nextTool`, or the tool stays.
 */
export function finishDrawing(options?: { discard?: boolean; nextTool?: Tool }) {
	return (dispatch: EditorDispatch, getState: () => EditorRootState): boolean => {
		const { draft } = getState().editor;
		const leave = (): void => {
			if (options?.nextTool === undefined) dispatch(restoreMode());
			else dispatch(setTool(options.nextTool));
		};
		if (!draft) {
			leave();
			return true;
		}
		const closed = closedDrawing(draft.vertices);
		if (isPolygonValid(closed)) {
			const existing = selectLevel(getState()).entities.find((e) => e.id === draft.entityId);
			const unchanged = !draft.entity && existing && isPolygonEntity(existing)
				&& existing.params.vertices.length === closed.length
				&& existing.params.vertices.every((v, i) => v.id === closed[i]!.id && v.x === closed[i]!.x && v.y === closed[i]!.y);
			if (!unchanged) {
				dispatch(commitPolygon({ entityId: draft.entityId, vertices: closed, entity: draft.entity ?? undefined }));
			}
			dispatch(endDraft());
			dispatch(setSelection([draft.entityId]));
		} else if (draft.vertices.length < 3 && draft.entity) {
			dispatch(endDraft());
		} else if (options?.discard) {
			dispatch(endDraft());
		} else {
			dispatch(armDiscard());
			editorToast.error(editorI18n.t('toast_shape_invalid'), { autoClose: 4000 });
			return false;
		}
		leave();
		return true;
	};
}

/** Goes on drawing the polygon `entityId`, new points going after its selected corner, or else its last one. */
export function startAddingCorners(entityId: string) {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		const entity = selectLevel(getState()).entities.find((e) => e.id === entityId);
		if (!entity || !isPolygonEntity(entity)) return;
		const { vertexSelectionIds } = getState().editor;
		dispatch(selectAndCleanEntities([entityId]));
		dispatch(setMode(EditorMode.addVertex));
		dispatch(startDraft(draftOrPending(null, entity, vertexSelectionIds)!));
	};
}

/** Drops the drawing (a polygon being edited stays as it was); redo brings it back. */
export function cancelDrawing() {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		if (getState().editor.draft) dispatch(abandonDraft());
	};
}

/** addVertex-mode click at `pos` (snapped): add a point after the anchor, move the anchor, or finish. */
export function placeVertexAt(pos: IPoint) {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		dispatch(ensureDraft());
		const placement = getPlacement(getState(), pos);
		switch (placement.kind) {
			case 'close':
				dispatch(finishDrawing());
				return;
			case 'setAnchor':
				dispatch(draftSetAnchor(placement.vertexId));
				return;
			case 'place':
				dispatch(draftPlace({ id: nanoid(), x: pos.x, y: pos.y }));
				return;
			default:
		}
	};
}

/** Backspace / undo while drawing: removes the last drawn point. Removing a new polygon's only point ends it. */
export function removeLastDrawnVertex() {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		dispatch(ensureDraft());
		const { draft } = getState().editor;
		if (!draft) return;
		if (draft.undoStack.length === 0 && draft.vertices.length <= 1 && draft.entity) {
			// ends the drawing, but redo can bring it back
			dispatch(abandonDraft());
			return;
		}
		if (draft.undoStack.length === 0 && draft.vertices.length <= 3 && !draft.entity) {
			editorToast.error(editorI18n.t('toast_cannot_remove_vertex'), { autoClose: 3000 });
			return;
		}
		dispatch(draftPop());
	};
}

/** Undo, except while drawing, where it removes the last drawn point. */
export function editorUndo() {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		const state = getState();
		if (state.editor.draft) {
			dispatch(removeLastDrawnVertex());
		} else if (selectCanUndo(state)) {
			dispatch(undo());
		}
	};
}

/** Redo; while drawing, puts back the last point undo removed (or the drawing undo emptied). */
export function editorRedo() {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		const state = getState();
		if (state.editor.draft) {
			dispatch(draftRedo());
		} else if (state.editor.abandonedDraft) {
			dispatch(restoreAbandonedDraft());
		} else if (selectCanRedo(state)) {
			dispatch(redo());
		}
	};
}
