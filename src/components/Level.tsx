import React, { useEffect, type FunctionComponent, type ReactNode } from 'react';
import { shallowEqual } from 'react-redux';
import { useApplication } from '@pixi/react';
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
	const editor = useEditorSelector((state) => ({
		position: state.editor.position,
		scale: state.editor.scale,
		renderZone: state.editor.renderZone,
		mode: state.editor.mode,
		panning: state.editor.panning,
	}), shallowEqual);
	const cameraPos = getCameraPos(editor.renderZone);
	const placementBlocked = usePlacementPreview()?.blocked ?? false;
	const cursor = getGlobalCursor(editor.mode, editor.panning, placementBlocked);
	const { app, isInitialised } = useApplication();

	// Pixi shows the cursor of the deepest thing under the pointer, never a parent's: the grid and entities outside
	// select mode have none, so they get Pixi's "default" style, which is the mode's cursor
	useEffect(() => {
		if (!isInitialised) return;
		const { events } = app.renderer;
		events.cursorStyles.default = cursor;
		// Pixi only applies it on the next pointer move: show it now (a mode change from the keyboard)
		app.canvas.style.cursor = cursor;
	}, [app, isInitialised, cursor]);

	return (
		<pixiContainer
			pivot={editor.position}
			scale={editor.scale}
			position={cameraPos}
			eventMode="static"
		>
			<Grid onBackgroundPointerDown={onBackgroundPointerDown} />
			{children}
		</pixiContainer>
	);
};

export default Level;
