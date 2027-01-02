import { useTranslation } from 'react-i18next';

import { setTestOffset } from '../store/editorSlice';
import { normalizedEntities } from '../store/geometry';
import { selectLevel } from '../store/index';
import type IPoint from '../types/point';
import type { SerializedLevel } from '../types/snapshot';
import { downloadBlob } from '../utils/download';
import { toFilename } from '../utils/io';
import { exportValidLevel } from '../utils/snapshot';
import { useDraftLibrary } from './useDrafts';
import { useEditorDispatch, useEditorStore } from './useEditorStore';
import { useEditorHost } from './useHost';

/** The level going out (to a file, the host's Test and Upload) and coming in from a file */
export function useLevelFile() {
	const { t } = useTranslation();
	const store = useEditorStore();
	const dispatch = useEditorDispatch();
	const { onTest, onUpload } = useEditorHost();
	const library = useDraftLibrary();

	/**
	 * The level as it leaves the editor (moved near (0,0), and how far), or null (after telling the user why) if it's
	 * invalid. What's being edited, and its autosave, stays where it is.
	 */
	function validSnapshot(): { level: SerializedLevel; offset: IPoint } | null {
		try {
			const state = store.getState();
			const level = selectLevel(state);
			const { entities, offset } = normalizedEntities(level.entities, state.editor.gridCellSize);
			return { level: exportValidLevel({ ...level, entities }), offset };
		} catch (err) {
			console.error(err);
			alert(t('alert_invalid_elements', { error: err instanceof Error ? err.message : JSON.stringify(err) }));
			return null;
		}
	}

	function exportFile(): void {
		const snapshot = validSnapshot()?.level;
		if (snapshot === undefined) return;
		const blob = new Blob([JSON.stringify(snapshot, null, '\t') + '\n'], { type: 'application/json; charset=utf-8' });
		downloadBlob(blob, toFilename(selectLevel(store.getState()).name, 'json'));
	}

	/** As a draft of its own: what was open stays in the list */
	async function importFile(file: File): Promise<void> {
		let level: unknown;
		try {
			level = JSON.parse(await file.text());
		} catch (err) {
			console.error(err);
			alert(t('alert_invalid_file'));
			return;
		}
		library.openLevel(level, null);
	}

	return {
		exportFile,
		importFile,
		/** only when the host has one */
		test: onTest && ((): void => {
			const snapshot = validSnapshot();
			if (snapshot === null) return;
			// the host reports positions in the level it was given (the viewCenter prop)
			dispatch(setTestOffset(snapshot.offset));
			onTest(snapshot.level, library.hostDraft());
		}),
		upload: onUpload && ((): void => {
			const snapshot = validSnapshot();
			if (snapshot !== null) onUpload(snapshot.level, library.hostDraft());
		}),
	};
}
