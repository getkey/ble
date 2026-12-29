import React, { useMemo, type FunctionComponent } from 'react';
import type { FederatedPointerEvent } from 'pixi.js';

import { darkSlateGray, primaryColor } from '../config';
import { handlesOf, type Handle } from '../hooks/touch';
import { useEditorSelector } from '../hooks/useEditorStore';
import { selectSelectedEntities } from '../store/index';
import { cornerColor, cornerRadius } from './look';
import Point from './Point';

/** What the selected objects can be pulled by: corners, the middles of edges, and a point on a circle's edge */
const Handles: FunctionComponent<{
	onPointerDown: (handle: Handle, ev: FederatedPointerEvent) => void;
}> = ({ onPointerDown }) => {
	const selected = useEditorSelector(selectSelectedEntities);
	// without a selection, zooming needn't draw anything
	const scale = useEditorSelector((state) => (state.editor.selectionIds.length > 0 ? state.editor.scale : 1));
	const lastEdge = useEditorSelector((state) => state.editor.edgeHandle);
	const vertexSelectionIds = useEditorSelector((state) => state.editor.vertexSelectionIds);
	const isDrawing = useEditorSelector((state) => state.editor.draft !== null);
	const selectedCorners = useMemo(() => new Set(vertexSelectionIds), [vertexSelectionIds]);
	if (isDrawing) return null;

	return handlesOf(selected, { scale, edgeHandle: lastEdge }).map((handle) => {
		const isMiddle = handle.kind === 'middle';
		return (
			<Point
				key={`${handle.kind}-${handle.vertexId ?? handle.entityId}`}
				fill={isMiddle ? darkSlateGray : cornerColor}
				stroke={isMiddle ? primaryColor : 0xffffff}
				position={handle}
				radius={isMiddle ? 5 : cornerRadius}
				strokeWidth={isMiddle ? 1.5 : 1}
				scale={1 / scale}
				onPointerDown={(ev) => onPointerDown(handle, ev)}
				isSelected={!isMiddle && handle.vertexId !== null && selectedCorners.has(handle.vertexId)}
			/>
		);
	});
};

export default Handles;
