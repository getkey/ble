import React, { useCallback, type FunctionComponent } from 'react';
import type { FederatedPointerEvent, Graphics } from 'pixi.js';

import { doorColor, doorHeight, doorWidth, lineWidth } from '../config';
import { getLineColor, getStrokeColor } from '../utils/color';
import { useEntityCursor } from '../hooks/useEntityCursor';
import './pixiExtend';

type Props = {
	x: number;
	y: number;
	rotation: number;
	rightFacing: boolean;
	onPointerDown?: (ev: FederatedPointerEvent) => void;
};

const Door: FunctionComponent<Props> = ({ x, y, rotation, rightFacing, onPointerDown }) => {
	const cursor = useEntityCursor();
	const draw = useCallback((g: Graphics) => {
		g.clear();

		// frame of the door
		g.rect(-doorWidth / 2, -doorHeight / 2, doorWidth, doorHeight)
			.fill(getStrokeColor(doorColor))
			.stroke({
				width: lineWidth,
				color: getLineColor(doorColor),
				alignment: 0,
			});

		// inside of the door
		g.poly([
			doorWidth / 2, -doorHeight / 2,
			doorWidth / 2 - 30, 15 - doorHeight / 2,
			doorWidth / 2 - 30, doorHeight / 2 - 15,
			doorWidth / 2, doorHeight / 2,
		])
			.fill(getStrokeColor(doorColor))
			.stroke({
				width: lineWidth,
				color: doorColor,
				alignment: 1,
			});

		// knob
		g.moveTo(77 - doorWidth / 2, 90 - doorHeight / 2)
			.lineTo(77 - doorWidth / 2, 100 - doorHeight / 2)
			.stroke({
				width: lineWidth,
				color: doorColor,
				alignment: 1,
			});
	}, []);

	return (
		<pixiGraphics
			draw={draw}
			x={x}
			y={y}
			rotation={rotation}
			scale={{ x: rightFacing ? -1 : 1, y: 1 }}
			eventMode="static"
			cursor={cursor}
			onPointerDown={onPointerDown}
		/>
	);
};

export default Door;
