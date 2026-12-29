import React, { useCallback, type FunctionComponent } from 'react';
import type { Graphics } from 'pixi.js';

import { selectColor } from '../config';
import { useEditorSelector } from '../hooks/useEditorStore';
import { entityAsAabb } from '../store/geometry';
import { selectSelectedEntities } from '../store/index';
import './pixiExtend';

/** A box around each selected object. One drawing for all of them: "Select all" can select thousands. */
const SelectionOutlines: FunctionComponent = () => {
	const selected = useEditorSelector(selectSelectedEntities);
	const scale = useEditorSelector((state) => state.editor.scale);
	const draw = useCallback((g: Graphics) => {
		g.clear();
		if (selected.length === 0) return;
		for (const entity of selected) {
			const { pos, w, h } = entityAsAabb(entity);
			g.rect(pos.x, pos.y, w, h);
		}
		// outside, where the objects don't cover it, and as thick at any zoom
		g.stroke({ width: 2 / scale, color: selectColor, alignment: 0 });
	}, [selected, scale]);

	return <pixiGraphics draw={draw} eventMode="none" />;
};

export default SelectionOutlines;
