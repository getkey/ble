import React, { useCallback, type FunctionComponent } from 'react';
import { lab } from 'd3-color';
import { interpolateLab } from 'd3-interpolate';
import type { FederatedPointerEvent, Graphics } from 'pixi.js';

import { darkSlateGray, eyeColor, hoppiColor, hoppiSize, lineWidth } from '../config';
import { hexToString, stringToHex } from '../utils/color';
import { useEntityCursor } from '../hooks/useEntityCursor';
import './pixiExtend';

const bodyLineColor = stringToHex(
	lab(hexToString(hoppiColor))
		.brighter(0.1)
		.formatHex(),
);

const bodyFillColor = stringToHex(
	lab(
		interpolateLab(
			hexToString(hoppiColor),
			hexToString(darkSlateGray),
		)(0.4),
	).formatHex(),
);

type Props = {
	x: number;
	y: number;
	rotation: number;
	onPointerDown?: (ev: FederatedPointerEvent) => void;
};

const Hoppi: FunctionComponent<Props> = ({ x, y, rotation, onPointerDown }) => {
	const cursor = useEntityCursor();
	const draw = useCallback((g: Graphics) => {
		g.clear();

		// body
		g.rect(-20, -20, hoppiSize, hoppiSize)
			.fill(bodyFillColor)
			.stroke({
				width: lineWidth,
				color: bodyLineColor,
				alignment: 0,
			});

		// face
		const faceLineWidth = 3;
		// left eye, right eye, mouth
		g.rect(-5, -10, faceLineWidth, 10)
			.rect(5, -7, faceLineWidth, 6)
			.rect(0, 6, faceLineWidth, 3)
			.fill(eyeColor);
	}, []);

	return (
		<pixiGraphics
			draw={draw}
			x={x}
			y={y}
			rotation={rotation}
			eventMode="static"
			cursor={cursor}
			onPointerDown={onPointerDown}
		/>
	);
};

export default Hoppi;
