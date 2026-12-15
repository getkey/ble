import React, { type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { DEG_TO_RAD, RAD_TO_DEG } from 'pixi.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faRulerCombined } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { setEntityAngle, startUndoGroup, stopUndoGroup } from '../store/levelSlice';
import NumberInput from './NumberInput';

const AngleInput = styled(NumberInput)`
	width: 6ex;
`;

const Container = styled.div`
	display: flex;
	flex-direction: column;
`;

type Props = {
	entityId: string;
	angle: number;
};

const AngleParam: FunctionComponent<Props> = ({ entityId, angle }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();

	const onChangeAngleSlider = (ev: ChangeEvent<HTMLInputElement>): void => {
		dispatch(setEntityAngle({ id: entityId, angle: ev.target.valueAsNumber * DEG_TO_RAD }));
	};

	const onChangeAngleInput = (nextAngle: number): void => {
		dispatch(setEntityAngle({ id: entityId, angle: nextAngle * DEG_TO_RAD }));
	};

	function onFocus(): void {
		dispatch(startUndoGroup());
	}
	function onBlur(): void {
		dispatch(stopUndoGroup());
	}

	// remove floating point inaccuracies (30° is stored as 29.999…°: flooring showed 29)
	const angleDegrees = Math.round(angle * RAD_TO_DEG);

	return (
		<Container>
			<label>
				<FontAwesomeIcon icon={faRulerCombined} />
				&#32;
				{t('param_angle')}
				&#32;
				<AngleInput
					min={-180}
					max={180}
					step={1}
					value={angleDegrees}
					onChange={onChangeAngleInput}
					onFocus={onFocus}
					onBlur={onBlur}
				/>
			</label>
			<input
				type="range"
				min="-180"
				max="180"
				step="1"
				value={angleDegrees}
				onChange={onChangeAngleSlider}
				onFocus={onFocus}
				onBlur={onBlur}
			/>
		</Container>
	);
};

export default AngleParam;
