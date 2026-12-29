/** Copy, cut and paste (the clipboard holds prefabs: see utils/serialization) */

import { editorI18n } from '../i18n';
import { snapToGrid } from '../utils/geom';
import { editorToast } from '../utils/toast';
import { deserializePrefab, serializePrefab } from '../utils/serialization';
import { deserializeEntity, serializeEntity } from '../utils/snapshot';
import { boxCenter, selectionAsAabb, translateEntityInPlace } from './geometry';
import { addEntities, removeEntities } from './levelSlice';
import type { EditorDispatch, EditorRootState } from './index';
import { selectSelectedEntities } from './selectors';
import { selectAndCleanEntities } from './actions';

/** Resolves to whether the browser let us put the selection in the clipboard */
export function copySelection() {
	return async (_dispatch: EditorDispatch, getState: () => EditorRootState): Promise<boolean> => {
		const selected = selectSelectedEntities(getState());
		if (selected.length === 0) return false;
		try {
			await navigator.clipboard.writeText(await serializePrefab(selected.map(serializeEntity)));
		} catch (err) {
			console.error('Couldn\'t copy', err);
			editorToast.error(editorI18n.t('toast_clipboard_refused'), { autoClose: 4000 });
			return false;
		}
		editorToast.success(editorI18n.t('toast_copied'), { autoClose: 1000 });
		return true;
	};
}

/** Removes what was selected, but only once it's safely in the clipboard */
export function cutSelection() {
	return async (dispatch: EditorDispatch, getState: () => EditorRootState): Promise<void> => {
		const ids = selectSelectedEntities(getState()).map((e) => e.id);
		if (await dispatch(copySelection())) dispatch(removeEntities(ids));
	};
}

/** Paste without the keyboard: the browser may ask, or refuse */
export function pasteFromSystem() {
	return async (dispatch: EditorDispatch): Promise<void> => {
		let content: string;
		try {
			content = await navigator.clipboard.readText();
		} catch (err) {
			console.error('Couldn\'t read the clipboard', err);
			editorToast.error(editorI18n.t('toast_clipboard_refused'), { autoClose: 4000 });
			return;
		}
		if (!await dispatch(pasteFromClipboard(content))) editorToast.error(editorI18n.t('toast_nothing_to_paste'), { autoClose: 4000 });
	};
}

/** Adds the objects in `clipboardContent`; false if it holds none */
export function pasteFromClipboard(clipboardContent: string) {
	return (dispatch: EditorDispatch, getState: () => EditorRootState): Promise<boolean> => deserializePrefab(clipboardContent.trim())
			.then((prefab) => {
				const { editor } = getState();
				const entities = prefab.map((entity) => deserializeEntity(entity as unknown as Record<string, unknown>));
				// around the view centre, moved by whole grid cells: what was on the grid stays on it (centring on a
				// grid point put copies an odd number of cells wide half a cell off)
				const copiedCenter = boxCenter(selectionAsAabb(entities));
				const offset = snapToGrid(
					{ x: editor.position.x - copiedCenter.x, y: editor.position.y - copiedCenter.y },
					editor.gridCellSize,
				);
				for (const entity of entities) translateEntityInPlace(entity, offset.x, offset.y);
				dispatch(addEntities(entities));
				dispatch(selectAndCleanEntities(entities.map((e) => e.id)));
				return true;
			})
			.catch((err) => {
				console.error('Couldn\'t paste prefab.', err);
				return false;
			});
}
