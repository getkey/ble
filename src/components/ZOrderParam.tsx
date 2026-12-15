import React, { Fragment, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { faLayerGroup } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { selectLevel } from '../store/index';
import { reorderEntity } from '../store/levelSlice';
import type { EditorEntity } from '../store/types';
import NumberWithSlider from './NumberWithSlider';

const Tip = styled.p`
	margin-bottom: 0;
`;

type Props = {
	entity: EditorEntity;
};

const ZOrderParam: FunctionComponent<Props> = ({ entity }) => {
	const { t } = useTranslation();
	const entities = useEditorSelector((state) => selectLevel(state).entities);
	const dispatch = useEditorDispatch();

	const position = entities.findIndex((e) => e.id === entity.id);

	return (
		<Fragment>
			<NumberWithSlider
				icon={faLayerGroup}
				label={t('param_z_order')}
				// shown from 1
				value={position + 1}
				min={1}
				max={entities.length}
				step={1}
				onChange={(shown) => dispatch(reorderEntity({ id: entity.id, position: shown - 1 }))}
			/>
			{entity.kind === 'hoppi' && (
				<Tip>{t('hoppi_camera_tip')}</Tip>
			)}
		</Fragment>
	);
};

export default ZOrderParam;
