/** Selectors over the whole editor state */

import { createSelector } from '@reduxjs/toolkit';

import { isPolygonEntity } from './geometry';
import { levelHistorySelectors } from './levelSlice';
import type { Material } from '../types/tool';
import type { EditorEntity, LevelState, PolygonEntity } from './types';
import type { EditorRootState } from './index';

export const selectLevel = (state: EditorRootState): LevelState => levelHistorySelectors.selectPresent(state.level);
export const selectCanUndo = (state: EditorRootState): boolean => levelHistorySelectors.selectCanUndo(state.level);
export const selectCanRedo = (state: EditorRootState): boolean => levelHistorySelectors.selectCanRedo(state.level);

const EMPTY_ENTITIES: EditorEntity[] = [];

export const selectSelectedEntities = createSelector(
	[(state: EditorRootState) => selectLevel(state).entities, (state: EditorRootState) => state.editor.selectionIds],
	(entities, selectionIds): EditorEntity[] => {
		if (selectionIds.length === 0) return EMPTY_ENTITIES;
		const idSet = new Set(selectionIds);
		return entities.filter((entity) => idSet.has(entity.id));
	},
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

/** What `get` gives for every entity: that value, null if they differ, undefined if one has none (or nothing is given) */
function common<T>(entities: ReadonlyArray<EditorEntity>, get: (entity: EditorEntity) => T | undefined): T | null | undefined {
	const values = new Set(entities.map(get));
	if (values.size === 0 || values.has(undefined)) return undefined;
	return values.size === 1 ? [...values][0] : null;
}

/** The material of the given shapes, null if mixed, undefined if not all of them have one */
export const commonMaterial = (entities: ReadonlyArray<EditorEntity>): Material | null | undefined =>
	common<Material>(entities, (entity) => (entity.kind === 'block' || entity.kind === 'ball' || entity.kind === 'paint' ? entity.type : undefined));

/** Whether they're fixed, null if mixed, undefined if some can't be either */
export const commonStatic = (entities: ReadonlyArray<EditorEntity>): boolean | null | undefined =>
	common(entities, (entity) => ('isStatic' in entity.params ? entity.params.isStatic : undefined));
