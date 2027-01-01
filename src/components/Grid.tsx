import React, { useCallback, useEffect, useRef, useState, type FunctionComponent } from 'react';
import { shallowEqual } from 'react-redux';
import { useApplication } from '@pixi/react';
import { Graphics, RenderTexture, type FederatedPointerEvent, type Renderer } from 'pixi.js';

import { useEditorSelector } from '../hooks/useEditorStore';
import { screenToWorld } from '../store/editorSlice';
import { isGraphicsLost } from '../utils/graphicsLoss';
import './pixiExtend';

type Props = {
	onBackgroundPointerDown: (ev: FederatedPointerEvent) => void;
};

/** One cell of the grid, repeated by the TilingSprite */
type Tile = {
	texture: RenderTexture;
	cellSize: number;
	lineWidth: number;
};

/** Draws the tile into its texture; while the graphics are lost, that waits until they come back */
function drawTile(renderer: Renderer, { texture, cellSize, lineWidth }: Tile): void {
	if (isGraphicsLost(renderer)) return;
	const graphics = new Graphics();
	// draw crisp left + top edges strictly inside [0, cellSize) x [0, cellSize)
	graphics
		.rect(0, 0, lineWidth, cellSize)
		.rect(lineWidth, 0, Math.max(0, cellSize - lineWidth), lineWidth)
		.fill({ color: 0x00ffff, alpha: 0.18 });
	renderer.render({ container: graphics, target: texture, clearColor: [0, 0, 0, 0] });
	graphics.destroy();
}

function makeTile(renderer: Renderer, cellSize: number, lineWidth: number): Tile {
	const texture = RenderTexture.create({
		width: cellSize,
		height: cellSize,
		resolution: 1,
		scaleMode: 'nearest',
		addressMode: 'repeat',
	});
	const tile = { texture, cellSize, lineWidth };
	drawTile(renderer, tile);
	return tile;
}

const Grid: FunctionComponent<Props> = ({ onBackgroundPointerDown }) => {
	// only what the grid depends on: not the selection, the cursor…
	const camera = useEditorSelector((state) => ({
		position: state.editor.position,
		scale: state.editor.scale,
		renderZone: state.editor.renderZone,
		gridCellSize: state.editor.gridCellSize,
	}), shallowEqual);
	const { app, isInitialised } = useApplication();
	/** every tile made so far: zooming back and forth (a pinch) goes through the same line widths again and again */
	const tilesRef = useRef<Tile[]>([]);
	const [tile, setTile] = useState<Tile | null>(null);

	const { gridCellSize, scale, renderZone } = camera;
	// the grid lines should grow when small scale so they don't disappear; the texture only changes with them, not on
	// every zoom step
	const lineWidth = Math.min(Math.max(1, Math.ceil(1 / scale)), gridCellSize);

	useEffect(() => {
		if (!isInitialised || !app.renderer || gridCellSize <= 0) {
			setTile(null);
			return;
		}
		let next = tilesRef.current.find((t) => t.cellSize === gridCellSize && t.lineWidth === lineWidth);
		if (!next) {
			next = makeTile(app.renderer, gridCellSize, lineWidth);
			tilesRef.current.push(next);
		}
		setTile(next);
	}, [app, isInitialised, gridCellSize, lineWidth]);

	// Pixi doesn't put back what was drawn on the graphics card when the graphics were lost
	useEffect(() => {
		if (!isInitialised) return;
		const { canvas } = app;
		const redraw = () => {
			for (const t of tilesRef.current) drawTile(app.renderer, t);
		};
		canvas.addEventListener('webglcontextrestored', redraw);
		return () => canvas.removeEventListener('webglcontextrestored', redraw);
	}, [app, isInitialised]);

	// A texture is destroyed only once React has handed the sprite another one: Pixi drawing a destroyed texture throws,
	// which stops its render loop for good and leaves the canvas blank (a fast pinch used to do that, as the old tile
	// was destroyed a frame later whether or not the sprite had moved on to the new one yet).
	// Tiles of another cell size than the shown one and the one coming (made, maybe not rendered yet) are done with.
	useEffect(() => {
		tilesRef.current = tilesRef.current.filter((t) => {
			if (t.cellSize === tile?.cellSize || t.cellSize === gridCellSize) return true;
			t.texture.destroy(true);
			return false;
		});
	}, [tile, gridCellSize]);

	// unmounted: the sprite is gone, so are its tiles. Not right away: StrictMode unmounts and remounts every component
	// once while the sprite stays, still drawing its tile.
	const freeAllTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => {
		clearTimeout(freeAllTimeout.current);
		return () => {
			freeAllTimeout.current = setTimeout(() => {
				for (const t of tilesRef.current) t.texture.destroy(true);
				tilesRef.current = [];
			});
		};
	}, []);

	const topLeft = screenToWorld(camera, { x: 0, y: 0 });
	const viewWidth = renderZone.width / scale;
	const viewHeight = renderZone.height / scale;

	const drawFallback = useCallback((g: Graphics) => {
		g.clear();
		g.rect(topLeft.x, topLeft.y, viewWidth, viewHeight).fill({ color: 0x000000, alpha: 0 });
	}, [topLeft.x, topLeft.y, viewWidth, viewHeight]);

	if (!isInitialised || gridCellSize <= 0 || !tile) {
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
			texture={tile.texture}
			width={viewWidth + gridCellSize * 2}
			height={viewHeight + gridCellSize * 2}
			eventMode="static"
			onPointerDown={onBackgroundPointerDown}
		/>
	);
};

export default Grid;
