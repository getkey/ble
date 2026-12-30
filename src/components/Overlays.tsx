import React, { type FunctionComponent } from 'react';
import styled from '@emotion/styled';

import { useEditorSelector } from '../hooks/useEditorStore';
import { useLayout } from '../hooks/useLayout';
import DrawingBar from './DrawingBar';
import GridControls from './GridControls';
import MaterialPicker from './MaterialPicker';
import SelectionBar from './SelectionBar';
import ToolRail from './ToolRail';
import { theme } from './ui';

/** Covers the canvas without catching what's meant for it: only the panels in it do */
const Layer = styled.div`
	position: absolute;
	inset: 0;
	z-index: 1;
	pointer-events: none;
`;

const Side = styled.div`
	position: absolute;
	top: 8px;
	inset-inline-start: 8px;
	display: flex;
	align-items: flex-start;
	gap: 6px;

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
	gap: 6px;

	/* the bar goes on from the row of tools under it: one bar, not two */
	&.upright {
		inset: 8px 0 0;
		gap: 0;

		& > .upright:not([class~=more]) {
			width: 100%;
			border-radius: 0;
			background: ${theme.onPrimary};
		}
		& > .more {
			margin-bottom: 8px;
		}
	}
	&.sideways {
		inset: 6px 6px max(6px, env(safe-area-inset-bottom));
	}
`;

/** The panels over the level */
const Overlays: FunctionComponent = () => {
	const { layout } = useLayout();
	const drawing = useEditorSelector((state) => state.editor.draft !== null);
	const hasSelection = useEditorSelector((state) => state.editor.selectionIds.length > 0);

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
				{drawing ? <DrawingBar /> : hasSelection && <SelectionBar />}
				{layout === 'upright' && <MaterialPicker />}
			</Bottom>
		</Layer>
	);
};

export default Overlays;
