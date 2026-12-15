import React, { useCallback, useEffect, useState, type FunctionComponent } from 'react';
import { shallowEqual } from 'react-redux';
import { useApplication } from '@pixi/react';
import { Graphics, Rectangle, type FederatedPointerEvent, type Texture } from 'pixi.js';

import { useEditorSelector } from '../hooks/useEditorStore';
import { screenToWorld } from '../store/editorSlice';
import './pixiExtend';

type Props = {
	onBackgroundPointerDown: (ev: FederatedPointerEvent) => void;
};

const Grid: FunctionComponent<Props> = ({ onBackgroundPointerDown }) => {
	// only what the grid depends on: not the selection, the cursor…
	const camera = useEditorSelector((state) => ({
		position: state.editor.position,
		scale: state.editor.scale,
		renderZone: state.editor.renderZone,
		gridCellSize: state.editor.gridCellSize,
	}), shallowEqual);
	const { app, isInitialised } = useApplication();
	const [texture, setTexture] = useState<Texture | null>(null);

	const { gridCellSize, scale, renderZone } = camera;
	// the grid lines should grow when small scale so they don't disappear; the texture only changes with them, not on
	// every zoom step
	const lineWidth = Math.min(Math.max(1, Math.ceil(1 / scale)), gridCellSize);

	useEffect(() => {
		if (!isInitialised || !app.renderer || gridCellSize <= 0) {
			setTexture(null);
			return;
		}

		const graphics = new Graphics();
		// draw crisp left + top edges strictly inside [0, gridCellSize) x [0, gridCellSize)
		graphics
			.rect(0, 0, lineWidth, gridCellSize)
			.rect(lineWidth, 0, Math.max(0, gridCellSize - lineWidth), lineWidth)
			.fill({ color: 0xffffff, alpha: 0.25 });

		const generated = app.renderer.generateTexture({
			target: graphics,
			frame: new Rectangle(0, 0, gridCellSize, gridCellSize),
			resolution: 1,
			textureSourceOptions: {
				scaleMode: 'nearest',
				addressMode: 'repeat',
			},
		});
		graphics.destroy();

		setTexture(generated);

		return () => {
			// Defer GPU disposal by one frame so TilingSprite swaps to the next texture first
			requestAnimationFrame(() => generated.destroy(true));
		};
	}, [app, isInitialised, gridCellSize, lineWidth]);

	const topLeft = screenToWorld(camera, { x: 0, y: 0 });
	const viewWidth = renderZone.width / scale;
	const viewHeight = renderZone.height / scale;

	const drawFallback = useCallback((g: Graphics) => {
		g.clear();
		g.rect(topLeft.x, topLeft.y, viewWidth, viewHeight).fill({ color: 0x000000, alpha: 0 });
	}, [topLeft.x, topLeft.y, viewWidth, viewHeight]);

	if (!isInitialised || gridCellSize <= 0 || !texture) {
		return (
			<pixiGraphics
				draw={drawFallback}
				eventMode="static"
				onPointerDown={onBackgroundPointerDown}
			/>
		);
	}

	const gridPos = {
		x: Math.floor(topLeft.x / gridCellSize) * gridCellSize,
		y: Math.floor(topLeft.y / gridCellSize) * gridCellSize,
	};

	return (
		<pixiTilingSprite
			position={gridPos}
			texture={texture}
			width={viewWidth + gridCellSize * 2}
			height={viewHeight + gridCellSize * 2}
			eventMode="static"
			onPointerDown={onBackgroundPointerDown}
		/>
	);
};

export default Grid;
