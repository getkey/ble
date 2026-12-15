import { configureStore, createSelector, type Middleware } from '@reduxjs/toolkit';
import { saveAs } from 'file-saver';
import { nanoid } from 'nanoid';

import { gridCellSizeStorageKey, levelStorageKey } from '../config';
import { editorI18n } from '../i18n';
import sampleLevel from '../sampleLevel.json';
import { EditorMode } from '../types/editor';
import type IPoint from '../types/point';
import { validateLevel, withClampedTimings } from '../utils/level';
import { pointSegmentDistanceSquared, snapToGrid } from '../utils/geom';
import { editorToast } from '../utils/toast';
import { centerEntities, getBounds } from '../utils/levelBounds';
import { deserializePrefab, serializePrefab } from '../utils/serialization';
import { deserializeEntity, deserializeLevel, exportableLevel, serializeEntity } from '../utils/snapshot';
import { getStorage, setStorage } from '../utils/storage';
import editorReducer, {
	createInitialEditorSliceState,
	abandonDraft,
	armDiscard,
	draftPlace,
	draftPop,
	draftRedo,
	restoreAbandonedDraft,
	draftSetAnchor,
	endDraft,
	forgetAbandonedDraft,
	pruneSelection,
	setMode,
	setPosition,
	setSelection,
	startDraft,
	type DrawDraft,
	type EditorSliceState,
} from './editorSlice';
import {
	createDefaultEntity,
	closedDrawing,
	isPolygonEntity,
	isPolygonValid,
	placeInDrawing,
	resolveDrawAnchor,
	verticesWithInserted,
} from './geometry';
import levelReducer, {
	addEntities,
	cleanEntities,
	createInitialLevelSliceState,
	levelHistorySelectors,
	loadLevel,
	removeEntities,
	removeVertices,
	commitPolygon,
	redo,
	undo,
	type LevelSliceState,
} from './levelSlice';
import type { EditorEntity, LevelState, PolygonEntity, Vertex } from './types';

export type EditorRootState = {
	level: LevelSliceState;
	editor: EditorSliceState;
};

/** Keeps editor.selectionIds and editor.vertexSelectionIds free of dangling references after level mutations/undo/redo */
const selectionPruningMiddleware: Middleware<object, EditorRootState> = (storeApi) => (next) => (action) => {
	const prevEntities = storeApi.getState().level.present.entities;
	const result = next(action);
	const state = storeApi.getState();
	if (state.level.present.entities !== prevEntities && (state.editor.selectionIds.length > 0 || state.editor.vertexSelectionIds.length > 0)) {
		const validEntityIds: string[] = [];
		const validVertexIds: string[] = [];
		const validESet = new Set<string>();
		const validVSet = new Set<string>();
		for (const entity of state.level.present.entities) {
			validEntityIds.push(entity.id);
			validESet.add(entity.id);
			if (isPolygonEntity(entity)) {
				for (const vertex of entity.params.vertices) {
					validVertexIds.push(vertex.id);
					validVSet.add(vertex.id);
				}
			}
		}
		const hasDangling =
			state.editor.selectionIds.some((id) => !validESet.has(id)) ||
			state.editor.vertexSelectionIds.some((id) => !validVSet.has(id));
		if (hasDangling) {
			storeApi.dispatch(pruneSelection({ validEntityIds, validVertexIds }));
		}
	}
	return result;
};

/** How long autosave waits after a level change, so a drag or typing doesn't save on every frame */
export const LEVEL_SAVE_DELAY_MS = 300;
const DEFAULT_GRID_CELL_SIZE = 60;

/**
 * A level change makes a drawing emptied by undo stale: redo then goes back to the level history. Only a real change:
 * focusing a field or pressing on a shape (an undo group that changes nothing) must not lose the drawing.
 */
const abandonedDraftMiddleware: Middleware<object, EditorRootState> = (storeApi) => (next) => (action) => {
	const before = storeApi.getState().level.present;
	const result = next(action);
	const state = storeApi.getState();
	if (state.editor.abandonedDraft !== null && state.level.present !== before) {
		storeApi.dispatch(forgetAbandonedDraft());
	}
	return result;
};

export function createEditorStore(options?: {
	initialLevel?: LevelState;
	gridCellSize?: number;
	persist?: boolean;
}) {
	const preloadedState: EditorRootState = {
		level: createInitialLevelSliceState(options?.initialLevel ?? deserializeLevel(sampleLevel as Record<string, unknown>)),
		editor: createInitialEditorSliceState(options?.gridCellSize ?? DEFAULT_GRID_CELL_SIZE),
	};

	const store = configureStore({
		reducer: {
			level: levelReducer,
			editor: editorReducer,
		},
		preloadedState,
		middleware: (getDefault) =>
			getDefault({ serializableCheck: false })
				.concat(selectionPruningMiddleware, abandonedDraftMiddleware),
	});

	if (options?.persist) {
		let lastLevel = store.getState().level.present;
		let lastGrid = store.getState().editor.gridCellSize;
		let saveTimer: ReturnType<typeof setTimeout> | null = null;
		// exporting and validating the whole level is too slow for every frame of a drag: save at most every
		// LEVEL_SAVE_DELAY_MS
		const saveLevel = () => {
			if (saveTimer !== null) clearTimeout(saveTimer);
			saveTimer = null;
			const level = store.getState().level.present;
			if (level === lastLevel) return;
			lastLevel = level;
			// only ever persist a valid level: drafts are left out, and if something is still invalid the
			// last valid save is kept
			const snapshot = exportableLevel(level);
			try {
				validateLevel(snapshot);
				setStorage(levelStorageKey, snapshot);
			} catch (err) {
				console.warn('Not persisting an invalid level', err);
			}
		};
		store.subscribe(() => {
			const { level, editor } = store.getState();
			if (level.present !== lastLevel && saveTimer === null) {
				saveTimer = setTimeout(saveLevel, LEVEL_SAVE_DELAY_MS);
			}
			if (editor.gridCellSize !== lastGrid) {
				lastGrid = editor.gridCellSize;
				setStorage(gridCellSizeStorageKey, lastGrid);
			}
		});
		// don't lose the last edits when the tab is closed or hidden before the delay is over
		if (typeof window !== 'undefined') {
			window.addEventListener('pagehide', saveLevel);
			document.addEventListener('visibilitychange', () => {
				if (document.visibilityState === 'hidden') saveLevel();
			});
		}
	}

	return store;
}

export type EditorStore = ReturnType<typeof createEditorStore>;
export type EditorDispatch = EditorStore['dispatch'];

function loadInitialLevelFromStorage(): LevelState {
	let initialRaw: Record<string, unknown> = sampleLevel as Record<string, unknown>;
	try {
		const storageLevel = withClampedTimings(getStorage(levelStorageKey));
		if (storageLevel !== null && typeof storageLevel === 'object') {
			try {
				validateLevel(storageLevel);
				initialRaw = storageLevel as Record<string, unknown>;
			} catch {
				if (window.confirm(editorI18n.t('confirm_corrupted_level'))) {
					const blob = new Blob([JSON.stringify(storageLevel)], { type: 'application/json; charset=utf-8' });
					saveAs(blob, 'invalid-level.json');
				}
			}
		}
	} catch (err) {
		alert(editorI18n.t('alert_invalid_level', { error: err instanceof Error ? err.message : String(err) }));
	}
	return deserializeLevel(initialRaw);
}

/** A broken saved value must not stop the editor from starting: fall back to the default */
function loadGridCellSizeFromStorage(): number {
	try {
		const saved = getStorage(gridCellSizeStorageKey);
		// 0 is "no grid"
		if (typeof saved === 'number' && Number.isFinite(saved) && saved >= 0) return saved;
	} catch (err) {
		console.warn('Ignoring the saved grid size', err);
	}
	return DEFAULT_GRID_CELL_SIZE;
}

let singletonStore: EditorStore | undefined;

/** Returns the lazily-created persistent editor store (preserved across Editor <-> Play switches). */
export function getEditorStore(): EditorStore {
	if (singletonStore) return singletonStore;
	singletonStore = createEditorStore({
		initialLevel: loadInitialLevelFromStorage(),
		gridCellSize: loadGridCellSizeFromStorage(),
		persist: true,
	});
	return singletonStore;
}

// Selectors

export const selectLevel = (state: EditorRootState): LevelState => levelHistorySelectors.selectPresent(state.level);
export const selectCanUndo = (state: EditorRootState): boolean => levelHistorySelectors.selectCanUndo(state.level);
export const selectCanRedo = (state: EditorRootState): boolean => levelHistorySelectors.selectCanRedo(state.level);

const ALL_MODES = Object.values(EditorMode);
const MODES_WITHOUT_ADD_VERTEX = ALL_MODES.filter((mode) => mode !== EditorMode.addVertex);
const EMPTY_ENTITIES: EditorEntity[] = [];

export const selectSelectedEntities = createSelector(
	[(state: EditorRootState) => selectLevel(state).entities, (state: EditorRootState) => state.editor.selectionIds],
	(entities, selectionIds): EditorEntity[] => {
		if (selectionIds.length === 0) return EMPTY_ENTITIES;
		const idSet = new Set(selectionIds);
		return entities.filter((entity) => idSet.has(entity.id));
	},
);

export const selectAvailableModes = createSelector(
	[selectSelectedEntities, (state: EditorRootState) => state.editor.draft !== null],
	(selected, drawing): EditorMode[] =>
		drawing || (selected.length === 1 && isPolygonEntity(selected[0]!)) ? ALL_MODES : MODES_WITHOUT_ADD_VERTEX,
);

// Composite actions / thunks

export function loadLevelAndCenter(rawLevel: Record<string, unknown>) {
	return (dispatch: EditorDispatch) => {
		const clamped = withClampedTimings(rawLevel);
		try {
			validateLevel(clamped);
		} catch (err) {
			console.error(err);
			editorToast.error(editorI18n.t('alert_invalid_level', { error: err instanceof Error ? err.message : String(err) }));
			return;
		}
		const levelState = deserializeLevel(clamped);
		dispatch(loadLevel(levelState));
		if (levelState.entities.length > 0) {
			const { top, right, bottom, left } = getBounds(levelState.entities);
			if (Number.isFinite(left) && Number.isFinite(right) && Number.isFinite(top) && Number.isFinite(bottom)) {
				dispatch(setPosition({
					x: left + (right - left) / 2,
					y: top + (bottom - top) / 2,
				}));
			}
		}
	};
}

export function createEntityAt(pos: IPoint) {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		const { editor } = getState();
		const entity = createDefaultEntity(editor.addType, pos, editor.gridCellSize);
		if (isPolygonEntity(entity)) {
			// polygons are drawn outside the level and only added once valid (finishDrawing)
			dispatch(selectAndCleanEntities([]));
			dispatch(setMode(EditorMode.addVertex));
			dispatch(startDraft({
				entityId: entity.id,
				entity,
				vertices: entity.params.vertices,
				anchorId: entity.params.vertices[0]!.id,
			}));
			return;
		}
		dispatch(addEntities([entity]));
		dispatch(selectAndCleanEntities([entity.id]));
	};
}

/** The single selected polygon, if any (the one addVertex mode starts drawing into). */
export function selectDrawTarget(state: EditorRootState): PolygonEntity | undefined {
	const selected = selectSelectedEntities(state);
	if (selected.length !== 1) return undefined;
	const entity = selected[0]!;
	return isPolygonEntity(entity) ? entity : undefined;
}

/** The drawing in progress, or the one the first addVertex click would start on the selected polygon. */
export function draftOrPending(
	draft: DrawDraft | null,
	target: PolygonEntity | undefined,
	vertexSelectionIds: ReadonlyArray<string>,
): Omit<DrawDraft, 'discardArmed' | 'undoStack' | 'redoStack'> | undefined {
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
export function computePlacement(draft: Omit<DrawDraft, 'discardArmed' | 'undoStack' | 'redoStack'> | undefined, pos: IPoint): Placement {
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
 * otherwise refuses (returns false, with a toast) unless `discard` is set. Then back to select mode.
 */
export function finishDrawing(options?: { discard?: boolean; nextMode?: EditorMode }) {
	return (dispatch: EditorDispatch, getState: () => EditorRootState): boolean => {
		const { draft } = getState().editor;
		const nextMode = options?.nextMode ?? EditorMode.select;
		if (!draft) {
			dispatch(setMode(nextMode));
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
		dispatch(setMode(nextMode));
		return true;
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

export const selectEditorCanRedo = (state: EditorRootState): boolean => (state.editor.draft
	? state.editor.draft.redoStack.length > 0
	: state.editor.abandonedDraft !== null || selectCanRedo(state));

/** removeVertices that tells the user when it was refused because a shape would become invalid. */
export function removeVerticesChecked(ids: string[]) {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		if (ids.length === 0) return;
		const before = selectLevel(getState());
		dispatch(removeVertices(ids));
		if (selectLevel(getState()) === before) {
			editorToast.error(editorI18n.t('toast_cannot_remove_vertex'), { autoClose: 3000 });
		}
	};
}

export function selectAndCleanEntities(nextIds: string[]) {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		const prevIds = getState().editor.selectionIds;
		const nextSet = new Set(nextIds);
		const deselected = prevIds.filter((id) => !nextSet.has(id));
		if (deselected.length > 0) {
			dispatch(cleanEntities({ entityIds: deselected }));
		}
		dispatch(setSelection(nextIds));
	};
}

export function copySelection() {
	return (_dispatch: EditorDispatch, getState: () => EditorRootState) => {
		const selected = selectSelectedEntities(getState());
		if (selected.length === 0) return;
		const processed = selected.map(serializeEntity);
		void serializePrefab(processed).then((prefab) => {
			editorToast.success(editorI18n.t('toast_copied'), { autoClose: 1000 });
			void navigator.clipboard.writeText(prefab);
		});
	};
}

export function cutSelection() {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		const selected = selectSelectedEntities(getState());
		if (selected.length === 0) return;
		dispatch(copySelection());
		dispatch(removeEntities(selected.map((e) => e.id)));
	};
}

export function pasteFromClipboard(clipboardContent: string) {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		void deserializePrefab(clipboardContent.trim())
			.then((prefab) => {
				const { editor } = getState();
				// around the view centre, moved by whole grid cells: what was on the grid stays on it (centring on a
				// grid point put copies an odd number of cells wide half a cell off)
				const { top, right, bottom, left } = getBounds(prefab);
				const copiedCenter = { x: (left + right) / 2, y: (top + bottom) / 2 };
				const offset = snapToGrid(
					{ x: editor.position.x - copiedCenter.x, y: editor.position.y - copiedCenter.y },
					editor.gridCellSize,
				);
				const target = { x: copiedCenter.x + offset.x, y: copiedCenter.y + offset.y };
				const centered = centerEntities(prefab, target) as Array<Record<string, unknown>>;
				const entities = centered.map(deserializeEntity);
				dispatch(addEntities(entities));
				dispatch(selectAndCleanEntities(entities.map((e) => e.id)));
			})
			.catch((err) => {
				console.error('Couldn\'t paste prefab.', err);
			});
	};
}
