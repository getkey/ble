import React, { useId, type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';

import { addTypeLabelKeys } from '../aliases';
import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { setAddType } from '../store/editorSlice';
import { AddType, ballAddTypes, blockAddTypes, miscAddTypes } from '../types/entity';
import { visuallyHiddenCss } from '../utils/buttons';

const ButtonContainer = styled.fieldset`
	display: flex;
	border: none;
	background-color: white;
	position: absolute;
	top: 100%;
	inset-inline-start: 0;
	margin: 0;
	z-index: 1;
`;

const Legend = styled.legend`
	${visuallyHiddenCss}
`;

const Label = styled.label`
	display: flex;
	color: black;
	white-space: nowrap;
`;

const AddTypeCategory = styled.div`
	margin: 0 0.5em;

	&:first-of-type {
		margin-inline-start: 0;
	}
	&:last-of-type {
		margin-inline-end: 0;
	}
`;

type Props = {
	/** after a type was picked */
	onPicked: () => void;
};

/** What the "add" mode adds: a radio group under the mode button (arrow keys move between the types). */
const AddTypeMenu: FunctionComponent<Props> = ({ onPicked }) => {
	const { t } = useTranslation();
	const name = useId();
	const currentAddType = useEditorSelector((state) => state.editor.addType);
	const dispatch = useEditorDispatch();

	function setBlockType(ev: ChangeEvent<HTMLInputElement>): void {
		if (!Object.values(AddType).some((allowedType) => allowedType === ev.target.value)) {
			throw new TypeError('Incorrect entity type');
		}
		dispatch(setAddType(ev.target.value as AddType));
	}

	return (
		<ButtonContainer>
			<Legend>{t('mode_addBlock')}</Legend>
			{[miscAddTypes, blockAddTypes, ballAddTypes].map((addTypes, i) => (
				<AddTypeCategory key={i}>
					{addTypes.map((type: AddType) => (
						<Label key={type}>
							<input
								type="radio"
								name={name}
								onChange={setBlockType}
								// a click picks and closes; arrow keys only move the choice
								onClick={(ev) => {
									if (ev.detail > 0) onPicked();
								}}
								onKeyDown={(ev) => {
									if (ev.key === 'Enter' || ev.key === 'Escape') {
										ev.preventDefault();
										ev.stopPropagation();
										onPicked();
									}
								}}
								checked={type === currentAddType}
								value={type}
							/>
							{t(addTypeLabelKeys[type])}
						</Label>
					))}
				</AddTypeCategory>
			))}
		</ButtonContainer>
	);
};

export default AddTypeMenu;
