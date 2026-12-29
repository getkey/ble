import React, { useCallback, type FunctionComponent } from 'react';
import type { Graphics } from 'pixi.js';

import { lineWidth, selectColor } from '../config';
import { useEditorSelector } from '../hooks/useEditorStore';
import { usePlacementPreview } from '../hooks/usePlacementPreview';
import { blockCorners, circleFrom } from '../store/index';
import { EditorMode } from '../types/editor';
import { Tool, materialFor } from '../types/tool';
import { drawMaterial, materialColors } from './look';
import './pixiExtend';

const ghostColor = 0x0000ff;
const blockedColor = 0xff3333;
const closeColor = 0x33dd66;
const pointRadius = 7; // same as ModifiablePolygon's vertices, in screen pixels
const ringRadius = 12;

/**
 * Add-mode ghost: where the next point lands (grid-snapped) and, while drawing, the edges it would create.
 * Red point and edges: the click is refused (the path would cross itself). Red closing edge only: the point
 * can be placed, but the shape can't be finished like that yet.
 */
/** The block or circle being dragged out, as it will be */
export const DrawBoxPreview: FunctionComponent = () => {
	const box = useEditorSelector((state) => state.editor.drawBox);
	const tool = useEditorSelector((state) => state.editor.tool);
	const material = useEditorSelector((state) => materialFor(state.editor.tool, state.editor.material));
	const cell = useEditorSelector((state) => state.editor.gridCellSize);

	const draw = useCallback((g: Graphics) => {
		g.clear();
		if (!box) return;
		if (tool === Tool.circle) {
			const circle = circleFrom(box.start, box.end, cell);
			if (!circle) return;
			g.circle(circle.center.x, circle.center.y, circle.radius);
		} else {
			const corners = blockCorners(box.start, box.end, cell);
			if (!corners) return;
			const { min, max } = corners;
			g.rect(min.x, min.y, max.x - min.x, max.y - min.y);
		}
		if (material === 'paint') g.fill(0xffffff);
		else drawMaterial(g, materialColors[material]);
	}, [box, tool, material, cell]);

	return <pixiGraphics draw={draw} eventMode="none" />;
};

const DrawPreview: FunctionComponent = () => {
	const scale = useEditorSelector((state) => state.editor.scale);
	const preview = usePlacementPreview();

	const draw = useCallback((g: Graphics) => {
		g.clear();
		if (!preview) return;
		const { cursor, vertices, anchorId, placement, blocked, mode } = preview;
		const px = 1 / scale;

		if (mode === EditorMode.addVertex && vertices.length > 0) {
			const anchorIndex = vertices.findIndex((v) => v.id === anchorId);
			const anchor = vertices[anchorIndex];
			if (anchor) {
				g.circle(anchor.x, anchor.y, ringRadius * px).stroke({ width: lineWidth * px, color: selectColor, alpha: 0.8 });
			}
			if (placement.kind === 'close') {
				const v = vertices.find((vertex) => vertex.id === placement.vertexId)!;
				g.circle(v.x, v.y, ringRadius * px).fill({ color: placement.closable ? closeColor : blockedColor, alpha: 0.45 });
				return;
			}
			if (placement.kind === 'setAnchor') {
				const v = vertices.find((vertex) => vertex.id === placement.vertexId)!;
				g.circle(v.x, v.y, ringRadius * px).stroke({ width: lineWidth * px, color: selectColor, alpha: 0.5 });
				return;
			}
			if (placement.kind === 'none') return;
			if (anchor) {
				g.moveTo(anchor.x, anchor.y).lineTo(cursor.x, cursor.y)
					.stroke({ width: lineWidth * px, color: blocked ? blockedColor : selectColor, alpha: 0.9 });
				if (vertices.length >= 2) {
					const successor = vertices[(anchorIndex + 1) % vertices.length]!;
					const closingOk = placement.kind === 'place' && placement.closedValid;
					g.moveTo(cursor.x, cursor.y).lineTo(successor.x, successor.y)
						.stroke({ width: lineWidth * px, color: closingOk ? selectColor : blockedColor, alpha: 0.4 });
				}
			}
		}

		g.circle(cursor.x, cursor.y, pointRadius * px)
			.fill({ color: blocked ? blockedColor : ghostColor, alpha: 0.5 })
			.stroke({ width: px, color: 0xffffff, alpha: 0.5 });
		if (blocked) {
			const r = pointRadius * 0.6 * px;
			g.moveTo(cursor.x - r, cursor.y - r).lineTo(cursor.x + r, cursor.y + r)
				.moveTo(cursor.x + r, cursor.y - r).lineTo(cursor.x - r, cursor.y + r)
				.stroke({ width: lineWidth * px, color: 0xffffff });
		}
	}, [preview, scale]);

	return <pixiGraphics draw={draw} eventMode="none" />;
};

export default DrawPreview;
