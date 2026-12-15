import React, { useEffect, useId, useState, type ChangeEvent, type FunctionComponent, type KeyboardEvent, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faDrawPolygon, faHandRock, faMousePointer, faShapes, type IconDefinition } from '@fortawesome/free-solid-svg-icons';

import { darkSlateGray, selectColor } from '../config';
import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { setMode } from '../store/editorSlice';
import { finishDrawing, selectAvailableModes } from '../store/index';
import { EditorMode } from '../types/editor';
import { buttonCss, primaryButtonCss, visuallyHiddenCss } from '../utils/buttons';
import { hexToString } from '../utils/color';
import AddTypeMenu from './AddTypeMenu';

const RadioGroup = styled.div`
	display: inline-flex;
	align-items: center;
`;

/** One mode: its radio, its button-looking label, and for "add" the type menu, anchored under the button */
const ModeItem = styled.span`
	position: relative;
	display: inline-flex;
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

// out of sight but focusable: Tab reaches the group, arrow keys change the mode
const RadioButton = styled.input`
	${visuallyHiddenCss}

	&:checked + label {
		${primaryButtonCss}
	}

	&:focus-visible + label {
		outline: 2px solid ${hexToString(selectColor)};
		outline-offset: 2px;
	}
`;

const icons: Record<EditorMode, IconDefinition> = {
	[EditorMode.select]: faMousePointer,
	[EditorMode.pan]: faHandRock,
	[EditorMode.addBlock]: faShapes,
	[EditorMode.addVertex]: faDrawPolygon,
};

const modeLabelKeys: Record<EditorMode, string> = {
	[EditorMode.select]: 'mode_select',
	[EditorMode.pan]: 'mode_pan',
	[EditorMode.addBlock]: 'mode_addBlock',
	[EditorMode.addVertex]: 'mode_addVertex',
};

const ModeBar: FunctionComponent = () => {
	const { t } = useTranslation();
	// ids unique in the page, should a host show two editors
	const idPrefix = useId();
	const mode = useEditorSelector((state) => state.editor.mode);
	const availableModes = useEditorSelector(selectAvailableModes);
	const dispatch = useEditorDispatch();
	// the type menu opens on entering the "add" mode; pressing its button again toggles it
	const [addMenuOpen, setAddMenuOpen] = useState(mode === EditorMode.addBlock);

	useEffect(() => {
		setAddMenuOpen(mode === EditorMode.addBlock);
	}, [mode]);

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

	function onAddLabelClick(ev: MouseEvent<HTMLLabelElement>): void {
		if (mode !== EditorMode.addBlock) return;
		ev.preventDefault();
		setAddMenuOpen((open) => !open);
	}

	function onAddRadioKeyDown(ev: KeyboardEvent<HTMLInputElement>): void {
		if (mode === EditorMode.addBlock && ev.key === 'Enter') {
			ev.preventDefault();
			setAddMenuOpen((open) => !open);
		}
	}

	return (
		<RadioGroup>
			{availableModes.map((availableMode: EditorMode) => {
				const id = `${idPrefix}-${availableMode}`;
				const isAdd = availableMode === EditorMode.addBlock;
				return (
					<ModeItem key={availableMode}>
						<RadioButton
							id={id}
							type="radio"
							name={`${idPrefix}-mode`}
							value={availableMode}
							checked={availableMode === mode}
							onChange={onChange}
							onKeyDown={isAdd ? onAddRadioKeyDown : undefined}
							aria-label={t(modeLabelKeys[availableMode])}
							aria-haspopup={isAdd ? 'true' : undefined}
							aria-expanded={isAdd ? addMenuOpen : undefined}
						/>
						<Label
							htmlFor={id}
							title={t(modeLabelKeys[availableMode])}
							onClick={isAdd ? onAddLabelClick : undefined}
						>
							<FontAwesomeIcon icon={icons[availableMode]} fixedWidth />
						</Label>
						{isAdd && mode === EditorMode.addBlock && addMenuOpen && (
							<AddTypeMenu onPicked={() => setAddMenuOpen(false)} />
						)}
					</ModeItem>
				);
			})}
		</RadioGroup>
	);
};

export default ModeBar;
