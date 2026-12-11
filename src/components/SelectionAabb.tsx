import React, { useCallback, type FunctionComponent } from 'react';
import type { Graphics } from 'pixi.js';
import type { Box } from 'sat';

import { selectColor } from '../config';
import './pixiExtend';

type Props = {
	aabb: Box;
	x: number;
	y: number;
};

const SelectionAabb: FunctionComponent<Props> = ({ aabb, x, y }) => {
	const { w, h } = aabb;
	const draw = useCallback((g: Graphics) => {
		g.clear();
		g.rect(-w / 2, -h / 2, w, h)
			.fill({ color: 0xffffff, alpha: 0 })
			.stroke({
				width: 2,
				color: selectColor,
				alignment: 1,
			});
	}, [w, h]);

	return <pixiGraphics draw={draw} x={x} y={y} />;
};

export default SelectionAabb;
