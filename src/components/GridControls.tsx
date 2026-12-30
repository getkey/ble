import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';

import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { setGridCellSize } from '../store/editorSlice';
import { fitLevel } from '../store/index';
import Dialog from './Dialog';
import NumberInput from './NumberInput';
import { FieldRow, Panel, TextButton, fieldCss, theme } from './ui';

const SizeInput = styled(NumberInput)`
	${fieldCss}
	width: 9ex;
`;

const GridSizeField: FunctionComponent = () => {
	const { t } = useTranslation();
	const gridCellSize = useEditorSelector((state) => state.editor.gridCellSize);
	const dispatch = useEditorDispatch();
	return (
		<FieldRow title={t('grid_tooltip')}>
			{t('grid')}
			<SizeInput min={0} value={gridCellSize} onChange={(size) => dispatch(setGridCellSize(size))} />
		</FieldRow>
	);
};

const Corner = styled(Panel)`
	position: absolute;
	top: 8px;
	inset-inline-end: 8px;
	display: flex;
	align-items: center;
	gap: 4px;
	padding: 2px 2px 2px 10px;

	[dir=rtl] & {
		padding: 2px 10px 2px 2px;
	}
`;

const FitButton = styled(TextButton)`
	border-color: transparent;
	background: transparent;
	color: ${theme.primary};
`;

const Hint = styled.p`
	margin: 4px 0 0;
	color: ${theme.muted};
`;

/** The grid's size and "Whole level", in the corner of the desktop layout */
const GridControls: FunctionComponent = () => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();
	return (
		<Corner>
			<GridSizeField />
			<FitButton type="button" onClick={() => dispatch(fitLevel())}>{t('whole_level')}</FitButton>
		</Corner>
	);
};

/** The same field in a window, from the phones' menu */
export const GridDialog: FunctionComponent<{ onClose: () => void }> = ({ onClose }) => {
	const { t } = useTranslation();
	return (
		<Dialog title={t('grid')} onClose={onClose}>
			<GridSizeField />
			<Hint>{t('grid_tooltip')}</Hint>
		</Dialog>
	);
};

export default GridControls;
