/** Thunks that combine several actions: loading, adding, selecting, removing */

import { editorI18n } from '../i18n';
import { EditorMode } from '../types/editor';
import type IPoint from '../types/point';
import { Tool, addTypeFor } from '../types/tool';
import { editorToast } from '../utils/toast';
import { parseLevel } from '../utils/snapshot';
import { setMode, setPosition, setSelection, setTool, startDraft } from './editorSlice';
import { createDefaultEntity, isPolygonEntity, viewCenterFor } from './geometry';
import { addEntities, cleanEntities, loadLevel, removeVertices } from './levelSlice';
import type { LevelState } from './types';
import type { EditorDispatch, EditorRootState } from './index';
import { selectLevel } from './selectors';

export function loadLevelAndCenter(rawLevel: Record<string, unknown>) {
	return (dispatch: EditorDispatch) => {
		let levelState: LevelState;
		try {
			levelState = parseLevel(rawLevel);
		} catch (err) {
			console.error(err);
			editorToast.error(editorI18n.t('alert_invalid_level', { error: err instanceof Error ? err.message : String(err) }));
			return;
		}
		dispatch(loadLevel(levelState));
		dispatch(setPosition(viewCenterFor(levelState.entities)));
	};
}

/** A click with the Shape tool starts a drawing; with Hoppi, Door or Text it adds one and goes back to Select. */
export function createEntityAt(pos: IPoint) {
	return (dispatch: EditorDispatch, getState: () => EditorRootState) => {
		const { editor } = getState();
		const entity = createDefaultEntity(addTypeFor(editor.tool, editor.material), pos, editor.gridCellSize);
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
		dispatch(setTool(Tool.select));
	};
}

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
