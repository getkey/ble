import React, { useCallback, type FunctionComponent } from 'react';
import type { Graphics } from 'pixi.js';

import { selectColor } from '../config';
import './pixiExtend';

type Props = {
	x: number;
	y: number;
	width: number;
	height: number;
};

const SelectionBox: FunctionComponent<Props> = ({ x, y, width, height }) => {
	const draw = useCallback((g: Graphics) => {
		g.clear();
		g.rect(0, 0, width, height)
			.fill({ color: selectColor, alpha: 0.2 })
			.stroke({ width: 1, color: selectColor });
	}, [width, height]);

	return <pixiGraphics draw={draw} x={x} y={y} />;
};

export default SelectionBox;
