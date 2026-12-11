import React, { type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPalette } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { setEntityFillColor, startUndoGroup, stopUndoGroup } from '../store/levelSlice';
import { hexToString, stringToHex } from '../utils/color';

const Container = styled.div`
	display: flex;
	flex-direction: column;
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

	function onFocus(): void {
		dispatch(startUndoGroup());
	}
	function onBlur(): void {
		dispatch(stopUndoGroup());
	}

	return (
		<Container>
			<label>
				<FontAwesomeIcon icon={faPalette} />
				&#32;
				{t('param_fill_color')}
				&#32;
				<input
					type="color"
					value={hexToString(fillColor)}
					onChange={onChange}
					onFocus={onFocus}
					onBlur={onBlur}
				/>
			</label>
		</Container>
	);
};

export default FillColorParam;
