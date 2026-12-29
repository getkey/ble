import React, { useCallback, useEffect, useState, type FunctionComponent } from 'react';
import { Assets, type FederatedPointerEvent, type Graphics, type Texture } from 'pixi.js';

import invalidPolygonUrl from '../../static/invalid_polygon.png';
import type IPoint from '../types/point';
import { useEntityCursor } from '../hooks/useEntityCursor';
import { drawMaterial } from './look';
import './pixiExtend';

let cachedInvalidTexture: Texture | null = null;
let loadingInvalidTexture: Promise<Texture | null> | undefined;

function loadInvalidPolygonTexture(): Promise<Texture | null> {
	if (cachedInvalidTexture) return Promise.resolve(cachedInvalidTexture);
	loadingInvalidTexture ??= Assets.load<Texture>(invalidPolygonUrl).then(
		(tex) => {
			tex.source.scaleMode = 'nearest';
			cachedInvalidTexture = tex;
			return tex;
		},
		(err: unknown) => {
			console.error('Failed to load invalid_polygon texture', err);
			loadingInvalidTexture = undefined;
			return null;
		},
	);
	return loadingInvalidTexture;
}

type Props = {
	fill: number;
	/** paint is drawn in its own colour, blocks in their material's look */
	isPaint: boolean;
	points: ReadonlyArray<IPoint>;
	showInvalidTexture: boolean;
	alpha?: number;
	onPointerDown?: (ev: FederatedPointerEvent) => void;
};

const Polygon: FunctionComponent<Props> = ({ fill, isPaint, points, showInvalidTexture, alpha = 1, onPointerDown }) => {
	const cursor = useEntityCursor();
	const [invalidTexture, setInvalidTexture] = useState<Texture | null>(() => cachedInvalidTexture);

	useEffect(() => {
		if (!showInvalidTexture || invalidTexture) return;
		let active = true;
		void loadInvalidPolygonTexture().then((tex) => {
			if (active && tex) setInvalidTexture(tex);
		});
		return () => {
			active = false;
		};
	}, [showInvalidTexture, invalidTexture]);

	const draw = useCallback((g: Graphics) => {
		g.clear();
		if (points.length === 0) return;

		g.poly(points as IPoint[]);
		if (isPaint) g.fill(fill);
		else drawMaterial(g, fill);

		if (showInvalidTexture && invalidTexture) {
			g.poly(points as IPoint[]).fill({
				texture: invalidTexture,
				textureSpace: 'global',
				color: 0xff0000,
			});
		}
	}, [fill, isPaint, points, showInvalidTexture, invalidTexture]);

	return (
		<pixiGraphics
			draw={draw}
			alpha={alpha}
			eventMode="static"
			cursor={cursor}
			onPointerDown={onPointerDown}
		/>
	);
};

export default Polygon;
