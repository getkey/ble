import React, { useCallback, type FunctionComponent } from 'react';
import type { Graphics } from 'pixi.js';
import type { Box } from 'sat';

import { selectColor } from '../config';
import { useEditorSelector } from '../hooks/useEditorStore';
import './pixiExtend';

type Props = {
	aabb: Box;
	x: number;
	y: number;
};

const SelectionAabb: FunctionComponent<Props> = ({ aabb, x, y }) => {
	const { w, h } = aabb;
	const scale = useEditorSelector((state) => state.editor.scale);
	const draw = useCallback((g: Graphics) => {
		g.clear();
		g.rect(-w / 2, -h / 2, w, h)
			.fill({ color: 0xffffff, alpha: 0 })
			.stroke({
				// outside, where the object doesn't cover it, and as thick at any zoom
				width: 2 / scale,
				color: selectColor,
				alignment: 0,
			});
	}, [w, h, scale]);

	return <pixiGraphics draw={draw} x={x} y={y} />;
};

export default SelectionAabb;
