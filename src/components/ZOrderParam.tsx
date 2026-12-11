import React, { Fragment, type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faLayerGroup } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { selectLevel } from '../store/index';
import { reorderEntity, startUndoGroup, stopUndoGroup } from '../store/levelSlice';
import type { EditorEntity } from '../store/types';
import NumberInput from './NumberInput';

const OrderInput = styled(NumberInput)`
	width: 6ex;
`;

const Tip = styled.p`
	margin-bottom: 0;
`;

const Container = styled.div`
	display: flex;
	flex-direction: column;
`;

type Props = {
	entity: EditorEntity;
};

const ZOrderParam: FunctionComponent<Props> = ({ entity }) => {
	const { t } = useTranslation();
	const entities = useEditorSelector((state) => selectLevel(state).entities);
	const dispatch = useEditorDispatch();

	const position = entities.findIndex((e) => e.id === entity.id);

	const onChange = (newPosition: number): void => {
		dispatch(reorderEntity({ id: entity.id, position: newPosition - 1 }));
	};
	const onChangeSlider = (ev: ChangeEvent<HTMLInputElement>): void => {
		dispatch(reorderEntity({ id: entity.id, position: ev.target.valueAsNumber - 1 }));
	};

	function onFocus(): void {
		dispatch(startUndoGroup());
	}
	function onBlur(): void {
		dispatch(stopUndoGroup());
	}

	const posDisplay = position + 1;
	return (
		<Fragment>
			<Container>
				<label>
					<FontAwesomeIcon icon={faLayerGroup} />
					&#32;
					{t('param_z_order')}
					&#32;
					<OrderInput
						value={posDisplay}
						min={1}
						max={entities.length}
						step={1}
						onChange={onChange}
						onFocus={onFocus}
						onBlur={onBlur}
					/>
				</label>
				<input
					type="range"
					min="1"
					max={entities.length}
					step="1"
					value={posDisplay}
					onChange={onChangeSlider}
					onFocus={onFocus}
					onBlur={onBlur}
				/>
			</Container>
			{entity.kind === 'hoppi' && (
				<Tip>{t('hoppi_camera_tip')}</Tip>
			)}
		</Fragment>
	);
};

export default ZOrderParam;
