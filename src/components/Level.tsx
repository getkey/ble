import React, { type FunctionComponent, type ReactNode } from 'react';
import type { FederatedPointerEvent } from 'pixi.js';

import { useEditorSelector } from '../hooks/useEditorStore';
import { usePlacementPreview } from '../hooks/usePlacementPreview';
import { getCameraPos, getGlobalCursor } from '../store/editorSlice';
import Grid from './Grid';
import './pixiExtend';

/**
 * This component makes the position of its children relative.
 * It's a sort of camera.
 */
type Props = {
	children: ReactNode;
	onBackgroundPointerDown: (ev: FederatedPointerEvent) => void;
};

const Level: FunctionComponent<Props> = ({ children, onBackgroundPointerDown }) => {
	const editor = useEditorSelector((state) => state.editor);
	const cameraPos = getCameraPos(editor.renderZone);
	const placementBlocked = usePlacementPreview()?.blocked ?? false;
	const cursor = getGlobalCursor(editor.mode, editor.panning, placementBlocked);

	return (
		<pixiContainer
			pivot={editor.position}
			scale={editor.scale}
			position={cameraPos}
			cursor={cursor}
			eventMode="static"
		>
			<Grid onBackgroundPointerDown={onBackgroundPointerDown} />
			{children}
		</pixiContainer>
	);
};

export default Level;
