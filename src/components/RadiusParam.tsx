import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircle } from '@fortawesome/free-regular-svg-icons';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { setEntityRadius, startUndoGroup, stopUndoGroup } from '../store/levelSlice';
import InfiniteRange from './InfiniteRange';
import NumberInput from './NumberInput';

const RadiusInput = styled(NumberInput)`
	width: 8ex;
`;

const Container = styled.div`
	display: flex;
	flex-direction: column;
`;

type Props = {
	entityId: string;
	radius: number;
};

const RadiusParam: FunctionComponent<Props> = ({ entityId, radius }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();

	const onChangeRadius = (nextRadius: number): void => {
		dispatch(setEntityRadius({ id: entityId, radius: nextRadius }));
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
				<FontAwesomeIcon icon={faCircle} />
				&#32;
				{t('param_radius')}
				&#32;
				<RadiusInput
					min={1}
					step={1}
					value={radius}
					onChange={onChangeRadius}
					onFocus={onFocus}
					onBlur={onBlur}
				/>
			</label>
			<InfiniteRange
				value={radius}
				min={1}
				step={1}
				onChange={onChangeRadius}
				onFocus={onFocus}
				onBlur={onBlur}
			/>
		</Container>
	);
};

export default RadiusParam;
