import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { zoomBy } from '../store/editorSlice';

// in then out comes back to the same zoom
const ZOOM_STEP = 1.1;
import ButtonReset from './ButtonReset';

const Container = styled.div`
	position: absolute;
	bottom: 16px;
	inset-inline-end: 16px;
	display: flex;
	flex-direction: column;
	background-color: white;
	border-radius: 4px;
	user-select: none;
`;

const Button = styled(ButtonReset)`
	padding: 2px 4px;
	font-size: 1.2rem;
	font-weight: bold;
`;

const Separator = styled.hr`
	margin: 0 4px;
	color: rgba(0, 0, 0, 0.5);
`;

const ZoomButtons: FunctionComponent = () => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();

	return (
		<Container>
			<Button title={t('zoom_in')} aria-label={t('zoom_in')} onClick={(): void => { dispatch(zoomBy(ZOOM_STEP)); }}>+</Button>
			<Separator />
			<Button title={t('zoom_out')} aria-label={t('zoom_out')} onClick={(): void => { dispatch(zoomBy(1 / ZOOM_STEP)); }}>-</Button>
		</Container>
	);
};

export default ZoomButtons;
