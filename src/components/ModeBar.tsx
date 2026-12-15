import React, { Fragment, type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faDrawPolygon, faHandRock, faMousePointer } from '@fortawesome/free-solid-svg-icons';

import { darkSlateGray } from '../config';
import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { setMode } from '../store/editorSlice';
import { finishDrawing, selectAvailableModes } from '../store/index';
import { EditorMode } from '../types/editor';
import { buttonCss, primaryButtonCss } from '../utils/buttons';
import { hexToString } from '../utils/color';
import AddButton from './AddButton';

const RadioGroup = styled.div`
	display: inline-flex;
	list-style-type: none;
	border: none;
	margin: 0;
	padding: 0;
	align-items: center;
`;

const Label = styled.label`
	${buttonCss}
	cursor: pointer;
	display: flex;
	align-items: center;
	color: ${hexToString(darkSlateGray)};

	svg {
		font-size: 1.5em;
	}
`;

const RadioButton = styled.input`
	display: none;
	&:checked + label {
		${primaryButtonCss}
	}
`;

const SelectButton: FunctionComponent<{ selected: boolean }> = () => (
	<FontAwesomeIcon icon={faMousePointer} fixedWidth />
);
const PanButton: FunctionComponent<{ selected: boolean }> = () => (
	<FontAwesomeIcon icon={faHandRock} fixedWidth />
);
const AddVertexButton: FunctionComponent<{ selected: boolean }> = () => (
	<FontAwesomeIcon icon={faDrawPolygon} />
);

const icons = {
	[EditorMode.select]: SelectButton,
	[EditorMode.pan]: PanButton,
	[EditorMode.addBlock]: AddButton,
	[EditorMode.addVertex]: AddVertexButton,
};

const modeLabelKeys: Record<EditorMode, string> = {
	[EditorMode.select]: 'mode_select',
	[EditorMode.pan]: 'mode_pan',
	[EditorMode.addBlock]: 'mode_addBlock',
	[EditorMode.addVertex]: 'mode_addVertex',
};

const ModeBar: FunctionComponent = () => {
	const { t } = useTranslation();
	const mode = useEditorSelector((state) => state.editor.mode);
	const availableModes = useEditorSelector(selectAvailableModes);
	const dispatch = useEditorDispatch();

	function onChange(ev: ChangeEvent<HTMLInputElement>): void {
		if (!availableModes.some((allowedMode: EditorMode) => allowedMode === ev.target.value)) {
			throw new TypeError('Incorrect editor mode');
		}
		const newMode: EditorMode = EditorMode[ev.target.value as keyof typeof EditorMode];
		if (mode === EditorMode.addVertex && newMode !== EditorMode.pan) {
			// commits the drawing (or drops a new one with < 3 points); refused while the shape is invalid
			dispatch(finishDrawing({ nextMode: newMode }));
			return;
		}
		dispatch(setMode(newMode));
	}

	return (
		<RadioGroup>
			{availableModes.map((availableMode: EditorMode) => {
				const selected = availableMode === mode;
				const Component = icons[availableMode];
				return (
					<Fragment key={availableMode}>
						<RadioButton
							id={`editor-mode-${availableMode}`}
							type="radio"
							name="editor-mode"
							value={availableMode}
							checked={selected}
							onChange={onChange}
						/>
						<Label
							htmlFor={`editor-mode-${availableMode}`}
							title={t(modeLabelKeys[availableMode])}
						>
							<Component selected={selected} />
						</Label>
					</Fragment>
				);
			})}
		</RadioGroup>
	);
};

export default ModeBar;
