import React, { type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { useUndoGroupHandlers } from '../hooks/useUndoGroupHandlers';
import { setEntityFillColor } from '../store/levelSlice';
import { hexToString, stringToHex } from '../utils/color';
import { FieldRow, fieldCss } from './ui';

const ColorInput = styled.input`
	${fieldCss}
	width: 72px;
	height: 40px;
	padding: 4px;
`;

type Props = {
	entityId: string;
	fillColor: number;
};

const FillColorParam: FunctionComponent<Props> = ({ entityId, fillColor }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();

	const onChange = (ev: ChangeEvent<HTMLInputElement>): void => {
		dispatch(setEntityFillColor({ id: entityId, fillColor: stringToHex(ev.target.value) }));
	};

	const { onFocus, onBlur } = useUndoGroupHandlers();

	return (
		<FieldRow>
			{t('param_fill_color')}
			<ColorInput
				type="color"
				value={hexToString(fillColor)}
				onChange={onChange}
				onFocus={onFocus}
				onBlur={onBlur}
			/>
		</FieldRow>
	);
};

export default FillColorParam;
