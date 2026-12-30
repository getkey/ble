import React, { useCallback, useMemo, type FunctionComponent } from 'react';
import { shallowEqual } from 'react-redux';
import type { Graphics } from 'pixi.js';

import { useEditorSelector } from '../hooks/useEditorStore';
import { cornersOf } from '../hooks/touch';
import { screenToWorld } from '../store/editorSlice';
import { selectLevel } from '../store/index';
import type IPoint from '../types/point';
import { Tool } from '../types/tool';
import { cornerLook, cornerRadius } from './look';
import './pixiExtend';

/** With more than this many in view they'd cover each other, and the level */
const MAX_CORNERS = 1500;

/**
 * While drawing corner by corner, the corners of the other shapes: a new one can go exactly on them (placementPoint
 * finds them). One drawing, of what's in view: a big level has tens of thousands.
 */
const OtherCorners: FunctionComponent = () => {
	const shown = useEditorSelector((state) => state.editor.tool === Tool.shape || state.editor.draft !== null);
	return shown ? <Corners /> : null;
};

const Corners: FunctionComponent = () => {
	const entities = useEditorSelector((state) => selectLevel(state).entities);
	const shapes = useMemo(() => {
		const byId = new Map(entities.map((entity) => [entity.id, entity]));
		return cornersOf(entities).map((shape) => ({ ...shape, look: cornerLook(byId.get(shape.entityId)) }));
	}, [entities]);
	const view = useEditorSelector(({ editor }) => ({
		position: editor.position,
		scale: editor.scale,
		renderZone: editor.renderZone,
	}), shallowEqual);
	// these show their own
	const drawnId = useEditorSelector((state) => state.editor.draft?.entityId);
	const selectionIds = useEditorSelector((state) => state.editor.selectionIds);

	const draw = useCallback((g: Graphics) => {
		g.clear();
		const { width, height } = view.renderZone;
		const min = screenToWorld(view, { x: -cornerRadius, y: -cornerRadius });
		const max = screenToWorld(view, { x: width + cornerRadius, y: height + cornerRadius });
		const own = new Set(selectionIds);
		if (drawnId !== undefined) own.add(drawnId);
		// one path for all the corners of a colour
		const inView = new Map<ReturnType<typeof cornerLook>, IPoint[]>();
		let count = 0;
		for (const { entityId, vertices, look } of shapes) {
			if (own.has(entityId)) continue;
			for (const vertex of vertices) {
				if (vertex.x < min.x || vertex.x > max.x || vertex.y < min.y || vertex.y > max.y) continue;
				if (++count > MAX_CORNERS) return;
				const sameLook = inView.get(look);
				if (sameLook) sameLook.push(vertex);
				else inView.set(look, [vertex]);
			}
		}
		for (const [{ fill, stroke }, points] of inView) {
			for (const { x, y } of points) g.circle(x, y, cornerRadius / view.scale);
			g.fill(fill).stroke({ width: 1 / view.scale, color: stroke });
		}
	}, [shapes, view, drawnId, selectionIds]);

	return <pixiGraphics draw={draw} eventMode="none" />;
};

export default OtherCorners;
