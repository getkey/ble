import { configureStore, type Middleware } from '@reduxjs/toolkit';

import { gridCellSizeStorageKey, levelStorageKey } from '../config';
import { editorI18n } from '../i18n';
import sampleLevel from '../sampleLevel.json';
import { downloadBlob } from '../utils/download';
import { deserializeLevel, exportValidLevel, parseLevel } from '../utils/snapshot';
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
			try {
				setStorage(levelStorageKey, exportValidLevel(level));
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

/**
 * The saved level, or the default one. A saved level that can't be read is offered for download, then replaced by the
 * default in storage at once: saving only happens on a change, so otherwise every start would ask again (#45).
 */
export function loadInitialLevelFromStorage(): LevelState {
	let stored: unknown = null;
	let broken = false;
	try {
		stored = getStorage(levelStorageKey);
	} catch (err) {
		broken = true;
		alert(editorI18n.t('alert_invalid_level', { error: err instanceof Error ? err.message : String(err) }));
	}
	if (stored !== null) {
		try {
			if (typeof stored !== 'object') throw new Error('not a level');
			return parseLevel(stored);
		} catch (err) {
			broken = true;
			console.warn('The saved level is invalid', err);
			if (window.confirm(editorI18n.t('confirm_corrupted_level'))) {
				const blob = new Blob([JSON.stringify(stored)], { type: 'application/json; charset=utf-8' });
				downloadBlob(blob, 'invalid-level.json');
			}
		}
	}
	if (broken) setStorage(levelStorageKey, sampleLevel);
	return deserializeLevel(sampleLevel as Record<string, unknown>);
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

export * from './selectors';
export * from './actions';
export * from './drawing';
export * from './clipboard';
export * from './shapes';
