import { configureStore, type Middleware } from '@reduxjs/toolkit';

import { gridCellSizeStorageKey } from '../config';
import sampleLevel from '../sampleLevel.json';
import { deserializeLevel } from '../utils/snapshot';
import { getStorage, setStorage } from '../utils/storage';
import editorReducer, { createInitialEditorSliceState, forgetAbandonedDraft, pruneSelection, type EditorSliceState } from './editorSlice';
import { isPolygonEntity, viewCenterFor } from './geometry';
import levelReducer, { createInitialLevelSliceState, type LevelSliceState } from './levelSlice';
import type { LevelState } from './types';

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
	saveGridSize?: boolean;
}) {
	const initialLevel = options?.initialLevel ?? deserializeLevel(sampleLevel as Record<string, unknown>);
	const preloadedState: EditorRootState = {
		level: createInitialLevelSliceState(initialLevel),
		editor: {
			...createInitialEditorSliceState(options?.gridCellSize ?? DEFAULT_GRID_CELL_SIZE),
			position: viewCenterFor(initialLevel.entities),
		},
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

	if (options?.saveGridSize) {
		let lastGrid = store.getState().editor.gridCellSize;
		store.subscribe(() => {
			const { gridCellSize } = store.getState().editor;
			if (gridCellSize === lastGrid) return;
			lastGrid = gridCellSize;
			setStorage(gridCellSizeStorageKey, lastGrid);
		});
	}

	return store;
}

export type EditorStore = ReturnType<typeof createEditorStore>;
export type EditorDispatch = EditorStore['dispatch'];

/** A broken saved value must not stop the editor from starting: fall back to the default */
export function loadGridCellSizeFromStorage(): number {
	try {
		const saved = getStorage(gridCellSizeStorageKey);
		// 0 is "no grid"
		if (typeof saved === 'number' && Number.isFinite(saved) && saved >= 0) return saved;
	} catch (err) {
		console.warn('Ignoring the saved grid size', err);
	}
	return DEFAULT_GRID_CELL_SIZE;
}

export * from './selectors';
export * from './actions';
export * from './drawing';
export * from './clipboard';
export * from './shapes';
