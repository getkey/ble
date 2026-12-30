import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { useLayout } from '../hooks/useLayout';
import { cancelDrawing, finishDrawing, removeLastDrawnVertex } from '../store/index';
import { Panel, TextButton } from './ui';

const Bar = styled(Panel)`
	flex: none;
	max-width: 100%;
	display: flex;
	flex-wrap: wrap;
	justify-content: center;
	gap: 6px;
`;

/** In place of the selection bar while a shape is drawn corner by corner */
const DrawingBar: FunctionComponent = () => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();
	const { layout } = useLayout();
	return (
		<Bar className={layout}>
			<TextButton type="button" look="primary" onClick={() => dispatch(finishDrawing())}>{t('done')}</TextButton>
			<TextButton type="button" onClick={() => dispatch(removeLastDrawnVertex())}>{t('remove_last_corner')}</TextButton>
			<TextButton type="button" look="danger" onClick={() => dispatch(cancelDrawing())}>{t('cancel')}</TextButton>
		</Bar>
	);
};

export default DrawingBar;
