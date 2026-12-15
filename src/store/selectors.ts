/** Selectors over the whole editor state */

import { createSelector } from '@reduxjs/toolkit';

import { EditorMode } from '../types/editor';
import { isPolygonEntity } from './geometry';
import { levelHistorySelectors } from './levelSlice';
import type { EditorEntity, LevelState, PolygonEntity } from './types';
import type { EditorRootState } from './index';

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

/** The single selected polygon, if any (the one addVertex mode starts drawing into). */
export function selectDrawTarget(state: EditorRootState): PolygonEntity | undefined {
	const selected = selectSelectedEntities(state);
	if (selected.length !== 1) return undefined;
	const entity = selected[0]!;
	return isPolygonEntity(entity) ? entity : undefined;
}

export const selectEditorCanRedo = (state: EditorRootState): boolean => (state.editor.draft
	? state.editor.draft.redoStack.length > 0
	: state.editor.abandonedDraft !== null || selectCanRedo(state));
