import React, { type FunctionComponent } from 'react';
import styled from '@emotion/styled';

import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { setGridCellSize } from '../store/editorSlice';
import ClearButton from './ClearButton';
import ModeBar from './ModeBar';
import NumberInput from './NumberInput';

const GridSizeInput = styled(NumberInput)`
	width: 6ex;
`;

const Container = styled.div`
	background-color: white;
	border-radius: 3px;
	display: flex;
	align-items: center;
	position: absolute;
	top: calc(100% + 0.75em);
	left: 0.5em;
`;

const ToolBar: FunctionComponent = () => {
	const gridCellSize = useEditorSelector((state) => state.editor.gridCellSize);
	const dispatch = useEditorDispatch();

	function onCellSizeChange(value: number): void {
		dispatch(setGridCellSize(value));
	}

	return (
		<Container>
			<ModeBar />
			<label>Grid size: <GridSizeInput min={0} value={gridCellSize} onChange={onCellSizeChange} /></label>
			<ClearButton />
		</Container>
	);
};

export default ToolBar;
