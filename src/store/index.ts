import { configureStore, createListenerMiddleware, createSelector, type Middleware } from '@reduxjs/toolkit';
import { saveAs } from 'file-saver';
import { toast } from 'react-toastify';

import { gridCellSizeStorageKey, levelStorageKey } from '../config';
import { editorI18n } from '../i18n';
import sampleLevel from '../sampleLevel.json';
import { EditorMode } from '../types/editor';
import type IPoint from '../types/point';
import { validateLevel, withClampedTimings } from '../utils/level';
import { centerEntities, getBounds } from '../utils/levelBounds';
import { deserializePrefab, serializePrefab } from '../utils/serialization';
import { deserializeEntity, deserializeLevel, serializeEntity, serializeLevel } from '../utils/snapshot';
import { getStorage, setStorage } from '../utils/storage';
import editorReducer, {
	createInitialEditorSliceState,
	pruneSelection,
	setMode,
	setPosition,
	setSelection,
	type EditorSliceState,
} from './editorSlice';
import { createDefaultEntity, isPolygonEntity } from './geometry';
import levelReducer, {
	addEntities,
	cleanEntities,
	createInitialLevelSliceState,
	levelHistorySelectors,
	loadLevel,
	removeEntities,
	type LevelSliceState,
} from './levelSlice';
import type { EditorEntity, LevelState } from './types';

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

export function createEditorStore(options?: {
	initialLevel?: LevelState;
	gridCellSize?: number;
	persist?: boolean;
}) {
	const listener = createListenerMiddleware();
	const preloadedState: EditorRootState = {
		level: createInitialLevelSliceState(options?.initialLevel ?? deserializeLevel(sampleLevel as Record<string, unknown>)),
		editor: createInitialEditorSliceState(options?.gridCellSize ?? 60),
	};

	const store = configureStore({
		reducer: {
			level: levelReducer,
			editor: editorReducer,
		},
		preloadedState,
		middleware: (getDefault) =>
			getDefault({ serializableCheck: false })
				.prepend(listener.middleware)
				.concat(selectionPruningMiddleware),
	});

	if (options?.persist) {
		let lastLevel = store.getState().level.present;
		let lastGrid = store.getState().editor.gridCellSize;
		store.subscribe(() => {
			const { level, editor } = store.getState();
			if (level.present !== lastLevel) {
				lastLevel = level.present;
				// an invalid level must not overwrite the last valid one, or the next visit would find it corrupted
				const serialized = serializeLevel(lastLevel);
				let valid = true;
				try {
					validateLevel(serialized);
				} catch {
					valid = false;
				}
				if (valid) setStorage(levelStorageKey, serialized);
			}
			if (editor.gridCellSize !== lastGrid) {
				lastGrid = editor.gridCellSize;
				setStorage(gridCellSizeStorageKey, lastGrid);
			}
		});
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

let singletonStore: EditorStore | undefined;

/** Returns the lazily-created persistent editor store (preserved across Editor <-> Play switches). */
export function getEditorStore(): EditorStore {
	if (singletonStore) return singletonStore;
	const savedGrid = getStorage(gridCellSizeStorageKey);
	const gridCellSize = typeof savedGrid === 'number' ? savedGrid : 60;
	singletonStore = createEditorStore({
		initialLevel: loadInitialLevelFromStorage(),
		gridCellSize,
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
	[selectSelectedEntities],
	(selected): EditorMode[] =>
		selected.length === 1 && isPolygonEntity(selected[0]!) ? ALL_MODES : MODES_WITHOUT_ADD_VERTEX,
);

// Composite actions / thunks

export function loadLevelAndCenter(rawLevel: Record<string, unknown>) {
	return (dispatch: EditorDispatch) => {
		const clamped = withClampedTimings(rawLevel);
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
		dispatch(addEntities([entity]));
		dispatch(setSelection([entity.id]));
		if (isPolygonEntity(entity)) {
			dispatch(setMode(EditorMode.addVertex));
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
			toast.success(editorI18n.t('toast_copied'), { autoClose: 1000 });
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
				const gridSnappedCenter = editor.gridCellSize > 0
					? {
						x: Math.round(editor.position.x / editor.gridCellSize) * editor.gridCellSize,
						y: Math.round(editor.position.y / editor.gridCellSize) * editor.gridCellSize,
					}
					: { ...editor.position };
				const centered = centerEntities(prefab, gridSnappedCenter) as Array<Record<string, unknown>>;
				const entities = centered.map(deserializeEntity);
				dispatch(addEntities(entities));
				dispatch(setSelection(entities.map((e) => e.id)));
			})
			.catch((err) => {
				console.error('Couldn\'t paste prefab.', err);
			});
	};
}
