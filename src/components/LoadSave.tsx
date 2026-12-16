import React, { Fragment, type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFloppyDisk, faFolderOpen, faPlay, faUpload } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch, useEditorStore } from '../hooks/useEditorStore';
import { useEditorHost } from '../hooks/useHost';
import { normalizedEntities, viewCenterFor } from '../store/geometry';
import { setPosition, setTestOffset } from '../store/editorSlice';
import { selectLevel } from '../store/index';
import { replaceLevel } from '../store/levelSlice';
import type IPoint from '../types/point';
import type { SerializedLevel } from '../types/snapshot';
import { selectColor } from '../config';
import { Button, buttonCss, visuallyHiddenCss } from '../utils/buttons';
import { hexToString } from '../utils/color';
import { downloadBlob } from '../utils/download';
import { toFilename } from '../utils/io';
import { InvalidLevelError } from '../utils/level';
import { exportValidLevel, parseLevel } from '../utils/snapshot';

const FilePicker = styled.label`
	${buttonCss};

	/* focusable (Tab, then Enter or Space opens the file dialog), but out of sight */
	& > input[type=file] {
		${visuallyHiddenCss}
	}

	&:has(> input:focus-visible) {
		outline: 2px solid ${hexToString(selectColor)};
		outline-offset: 2px;
	}
`;


const LoadSave: FunctionComponent = () => {
	const { t } = useTranslation();
	const store = useEditorStore();
	const dispatch = useEditorDispatch();
	const { onTest: hostOnTest, onUpload: hostOnUpload } = useEditorHost();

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

	function onSave(): void {
		const snapshot = validSnapshot()?.level;
		if (snapshot === undefined) return;

		const level = selectLevel(store.getState());
		const filename = toFilename(level.name, 'json');
		const snapshotStr = JSON.stringify(snapshot, null, '\t') + '\n';

		const blob = new Blob([snapshotStr], { type: 'application/json; charset=utf-8' });
		downloadBlob(blob, filename);
	}

	function onLoad(ev: ChangeEvent<HTMLInputElement>): void {
		if (ev.target.files === null || ev.target.files.length < 1) return;

		const file = ev.target.files[0]!;
		const reader = new FileReader();
		reader.addEventListener('load', (ev_) => {
			if (ev_.target === null) return;

			try {
				const level = parseLevel(JSON.parse(ev_.target.result as string));
				dispatch(replaceLevel(level));
				dispatch(setPosition(viewCenterFor(level.entities)));
			} catch (err) {
				console.error(err);
				alert(err instanceof InvalidLevelError
					? t('alert_invalid_level', { error: err.message })
					: t('alert_invalid_file'));
			}
		});
		reader.readAsText(file);
		ev.target.value = '';
	}

	function testInHost(handler: (level: SerializedLevel) => void): void {
		const snapshot = validSnapshot();
		if (snapshot === null) return;
		// the host reports positions in the level it was given (the viewCenter prop)
		dispatch(setTestOffset(snapshot.offset));
		handler(snapshot.level);
	}

	function uploadToHost(handler: (level: SerializedLevel) => void): void {
		const snapshot = validSnapshot();
		if (snapshot !== null) handler(snapshot.level);
	}

	return (
		<Fragment>
			{hostOnTest && (
				<Button onClick={() => testInHost(hostOnTest)}>
					<FontAwesomeIcon icon={faPlay} />
					&#32;
					{t('test')}
				</Button>
			)}
			{hostOnUpload && (
				<Button onClick={() => uploadToHost(hostOnUpload)}>
					<FontAwesomeIcon icon={faUpload} />
					&#32;
					{t('upload')}
				</Button>
			)}
			<FilePicker>
				<FontAwesomeIcon icon={faFolderOpen} />
				&#32;
				{t('import')}<input accept="application/json" type="file" onChange={onLoad} />
			</FilePicker>
			<Button onClick={onSave}>
				<FontAwesomeIcon icon={faFloppyDisk} />
				&#32;
				{t('export')}
			</Button>
		</Fragment>
	);
};

export default LoadSave;
