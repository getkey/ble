import React, { useCallback, type FunctionComponent } from 'react';
import type { FederatedPointerEvent, Graphics } from 'pixi.js';

import { useEntityCursor } from '../hooks/useEntityCursor';
import './pixiExtend';

type Props = {
	fill: number;
	radius: number;
	x: number;
	y: number;
	onPointerDown?: (ev: FederatedPointerEvent) => void;
};

const Circle: FunctionComponent<Props> = ({ fill, radius, x, y, onPointerDown }) => {
	const cursor = useEntityCursor();
	const draw = useCallback((g: Graphics) => {
		g.clear();
		g.circle(0, 0, radius).fill(fill);
	}, [fill, radius]);

	return (
		<pixiGraphics
			draw={draw}
			x={x}
			y={y}
			eventMode="static"
			cursor={cursor}
			onPointerDown={onPointerDown}
		/>
	);
};

export default Circle;
