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
			})
			.catch((err) => {
				console.error('Couldn\'t paste prefab.', err);
			});
	};
}
