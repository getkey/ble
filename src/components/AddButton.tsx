import React, { Fragment, useEffect, useState, type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faShapes } from '@fortawesome/free-solid-svg-icons';

import { addTypeLabelKeys } from '../aliases';
import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { setAddType } from '../store/editorSlice';
import { AddType, ballAddTypes, blockAddTypes, miscAddTypes } from '../types/entity';

type Props = {
	selected: boolean;
};

const ButtonContainer = styled.fieldset`
	display: flex;
	border: none;
	background-color: white;
	position: absolute;
	top: 100%;
`;

const Label = styled.label`
	display: flex;
	color: black;
	white-space: nowrap;
`;

const AddTypeCategory = styled.div`
	margin: 0 0.5em;

	&:first-child {
		margin-inline-start: 0;
	}
	&:last-child {
		margin-inline-end: 0;
	}
`;

const AddButton: FunctionComponent<Props> = ({ selected }) => {
	const { t } = useTranslation();
	const [showDropdown, setShowDropdown] = useState(selected);
	const currentAddType = useEditorSelector((state) => state.editor.addType);
	const dispatch = useEditorDispatch();

	useEffect(() => {
		setShowDropdown(selected);
	}, [selected]);

	function setBlockType(ev: ChangeEvent<HTMLInputElement>): void {
		if (!Object.values(AddType).some((allowedType) => allowedType === ev.target.value)) {
			throw new TypeError('Incorrect entity type');
		}
		const addType = ev.target.value as AddType;

		setShowDropdown(false);
		dispatch(setAddType(addType));
	}

	function toggleDropdown(): void {
		setShowDropdown(!showDropdown);
	}

	return (
		<Fragment>
			<FontAwesomeIcon icon={faShapes} onClick={toggleDropdown} />
			{showDropdown && (
				<ButtonContainer>
					{[miscAddTypes, blockAddTypes, ballAddTypes].map((addTypes, i) => (
						<AddTypeCategory key={i}>
							{addTypes.map((type: AddType) => (
								<Label key={type}>
									<input
										type="radio"
										onChange={setBlockType}
										checked={type === currentAddType}
										value={type}
									/>
									{t(addTypeLabelKeys[type])}
								</Label>
							))}
						</AddTypeCategory>
					))}
				</ButtonContainer>
			)}
		</Fragment>
	);
};

export default AddButton;
