import React, { type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faDroplet } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { setEntityOpacity, startUndoGroup, stopUndoGroup } from '../store/levelSlice';
import NumberInput from './NumberInput';

const OpacityInput = styled(NumberInput)`
	width: 6ex;
`;

const Container = styled.div`
	display: flex;
	flex-direction: column;
`;

type Props = {
	entityId: string;
	opacity: number;
};

const OpacityParam: FunctionComponent<Props> = ({ entityId, opacity }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();

	const onChange = (newOpacity: number): void => {
		dispatch(setEntityOpacity({ id: entityId, opacity: newOpacity }));
	};

	function onFocus(): void {
		dispatch(startUndoGroup());
	}
	function onBlur(): void {
		dispatch(stopUndoGroup());
	}

	const min = 0;
	const max = 1;
	const step = 0.01;

	return (
		<Container>
			<label>
				<FontAwesomeIcon icon={faDroplet} />
				&#32;
				{t('param_opacity')}
				&#32;
				<OpacityInput
					value={opacity}
					min={min}
					max={max}
					step={step}
					onChange={onChange}
					onFocus={onFocus}
					onBlur={onBlur}
				/>
			</label>
			<input
				type="range"
				min={min}
				max={max}
				step={step}
				value={opacity}
				onChange={(ev: ChangeEvent<HTMLInputElement>) => onChange(ev.target.valueAsNumber)}
				onFocus={onFocus}
				onBlur={onBlur}
			/>
		</Container>
	);
};

export default OpacityParam;
