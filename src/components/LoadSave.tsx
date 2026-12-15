import React, { Fragment, type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { saveAs } from 'file-saver';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFolderOpen, faPlay, faSave, faUpload } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch, useEditorStore } from '../hooks/useEditorStore';
import { useEditorHost } from '../hooks/useHost';
import { selectLevel } from '../store/index';
import { replaceLevel } from '../store/levelSlice';
import type { SerializedLevel } from '../types/snapshot';
import { selectColor } from '../config';
import { buttonCss, visuallyHiddenCss } from '../utils/buttons';
import { hexToString } from '../utils/color';
import { toFilename } from '../utils/io';
import { InvalidLevelError, validateLevel, withClampedTimings } from '../utils/level';
import { deserializeLevel, exportableLevel } from '../utils/snapshot';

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

const Button = styled.button`
	${buttonCss};
`;

const LoadSave: FunctionComponent = () => {
	const { t } = useTranslation();
	const store = useEditorStore();
	const dispatch = useEditorDispatch();
	const { onTest: hostOnTest, onUpload: hostOnUpload } = useEditorHost();

	function prepareSnapshot(): SerializedLevel {
		// drafts and invalid entities are left out (the level being edited isn't touched)
		return exportableLevel(selectLevel(store.getState()));
	}

	function onSave(): void {
		const snapshot = prepareSnapshot();

		try {
			validateLevel(snapshot);
		} catch (err) {
			alert(t('alert_invalid_elements', { error: err instanceof Error ? err.message : JSON.stringify(err) }));
			return;
		}

		const level = selectLevel(store.getState());
		const filename = toFilename(level.name, 'json');
		const snapshotStr = JSON.stringify(snapshot, null, '\t') + '\n';

		const blob = new Blob([snapshotStr], { type: 'application/json; charset=utf-8' });
		saveAs(blob, filename);
	}

	function onLoad(ev: ChangeEvent<HTMLInputElement>): void {
		if (ev.target.files === null || ev.target.files.length < 1) return;

		const file = ev.target.files[0]!;
		const reader = new FileReader();
		reader.addEventListener('load', (ev_) => {
			if (ev_.target === null) return;

			try {
				const raw = JSON.parse(ev_.target.result as string) as Record<string, unknown>;
				const clamped = withClampedTimings(raw);
				validateLevel(clamped);
				const levelState = deserializeLevel(clamped);
				dispatch(replaceLevel(levelState));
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

	function sendLevelToHost(handler: (level: SerializedLevel) => void): void {
		const snapshot = prepareSnapshot();

		try {
			validateLevel(snapshot);
		} catch (err) {
			console.error(err);
			alert(t('alert_invalid_elements', { error: err instanceof Error ? err.message : JSON.stringify(err) }));
			return;
		}

		handler(snapshot);
	}

	return (
		<Fragment>
			{hostOnTest && (
				<Button onClick={() => sendLevelToHost(hostOnTest)}>
					<FontAwesomeIcon icon={faPlay} />
					&#32;
					{t('test')}
				</Button>
			)}
			{hostOnUpload && (
				<Button onClick={() => sendLevelToHost(hostOnUpload)}>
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
				<FontAwesomeIcon icon={faSave} />
				&#32;
				{t('export')}
			</Button>
		</Fragment>
	);
};

export default LoadSave;
