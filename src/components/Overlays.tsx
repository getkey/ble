import React, { type FunctionComponent } from 'react';
import styled from '@emotion/styled';

import { useEditorSelector } from '../hooks/useEditorStore';
import { useLayout } from '../hooks/useLayout';
import DrawingBar from './DrawingBar';
import GridControls from './GridControls';
import MaterialPicker from './MaterialPicker';
import SelectionBar from './SelectionBar';
import ToolRail from './ToolRail';

/** Covers the canvas without catching what's meant for it: only the panels in it do */
const Layer = styled.div`
	position: absolute;
	inset: 0;
	z-index: 1;
	pointer-events: none;
`;

const Side = styled.div`
	position: absolute;
	top: 12px;
	inset-inline-start: 12px;
	display: flex;
	align-items: flex-start;
	gap: 8px;

	&.sideways {
		top: 6px;
		inset-inline-start: 6px;
	}
`;

const Bottom = styled.div`
	position: absolute;
	inset: 8px;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: flex-end;
	gap: 8px;

	&.sideways {
		inset: 6px 6px max(6px, env(safe-area-inset-bottom));
	}
`;

/** The panels over the level */
const Overlays: FunctionComponent = () => {
	const { layout } = useLayout();
	const drawing = useEditorSelector((state) => state.editor.draft !== null);
	const hasSelection = useEditorSelector((state) => state.editor.selectionIds.length > 0);
	// a new selection starts with More options closed
	const firstSelected = useEditorSelector((state) => state.editor.selectionIds[0]);

	return (
		<Layer>
			{layout !== 'upright' && (
				<Side className={layout}>
					<ToolRail />
					<MaterialPicker />
				</Side>
			)}
			{layout === 'desktop' && <GridControls />}
			<Bottom className={layout}>
				{drawing ? <DrawingBar /> : hasSelection && <SelectionBar key={firstSelected} />}
				{layout === 'upright' && <MaterialPicker />}
			</Bottom>
		</Layer>
	);
};

export default Overlays;
