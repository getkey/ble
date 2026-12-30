import React, { useCallback, type FunctionComponent } from 'react';
import type { FederatedPointerEvent, Graphics } from 'pixi.js';

import { lineWidth, selectColor } from '../config';
import type IPoint from '../types/point';
import { useEntityCursor } from '../hooks/useEntityCursor';
import './pixiExtend';

type Props = {
	fill: number;
	stroke: number;
	radius: number;
	strokeWidth: number;
	isSelected: boolean;
	position: IPoint;
	scale: number;
	onPointerDown?: (ev: FederatedPointerEvent) => void;
};

const Point: FunctionComponent<Props> = ({
	fill,
	stroke,
	radius,
	strokeWidth,
	isSelected,
	position,
	scale,
	onPointerDown,
}) => {
	const cursor = useEntityCursor();
	const draw = useCallback((g: Graphics) => {
		g.clear();
		g.circle(0, 0, radius)
			.fill(isSelected ? 0xffffff : fill)
			.stroke(
				isSelected
					? { width: lineWidth * 1.5, color: selectColor }
					: { width: strokeWidth, color: stroke },
			);
	}, [fill, stroke, radius, strokeWidth, isSelected]);

	return (
		<pixiGraphics
			draw={draw}
			position={position}
			scale={scale}
			eventMode="static"
			cursor={cursor}
			onPointerDown={onPointerDown}
		/>
	);
};

export default Point;
