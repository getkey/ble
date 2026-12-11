import React, { useCallback, useEffect, useState, type FunctionComponent } from 'react';
import { useApplication } from '@pixi/react';
import { Graphics, Rectangle, type FederatedPointerEvent, type Texture } from 'pixi.js';

import { useEditorSelector } from '../hooks/useEditorStore';
import { screenToWorld } from '../store/editorSlice';
import './pixiExtend';

type Props = {
	onBackgroundPointerDown: (ev: FederatedPointerEvent) => void;
};

const Grid: FunctionComponent<Props> = ({ onBackgroundPointerDown }) => {
	const editor = useEditorSelector((state) => state.editor);
	const { app, isInitialised } = useApplication();
	const [texture, setTexture] = useState<Texture | null>(null);

	const { gridCellSize, scale, renderZone } = editor;

	useEffect(() => {
		if (!isInitialised || !app.renderer || gridCellSize <= 0) {
			setTexture(null);
			return;
		}

		const graphics = new Graphics();
		// the grid lines should grow when small scale so they don't disappear
		const lineWidth = Math.ceil(1 / scale);
		graphics
			.moveTo(0, gridCellSize)
			.lineTo(0, 0)
			.lineTo(gridCellSize, 0)
			.stroke({
				width: lineWidth,
				color: 0xffffff,
				alpha: 0.25,
				alignment: 0,
			});

		const generated = app.renderer.generateTexture({
			target: graphics,
			frame: new Rectangle(0, 0, gridCellSize, gridCellSize),
		});
		generated.source.scaleMode = 'nearest';
		graphics.destroy();

		setTexture(generated);

		return () => {
			generated.destroy(true);
		};
	}, [app, isInitialised, gridCellSize, scale]);

	const topLeft = screenToWorld(editor, { x: 0, y: 0 });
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
