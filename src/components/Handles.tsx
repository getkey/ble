import React, { useMemo, type FunctionComponent } from 'react';
import type { FederatedPointerEvent } from 'pixi.js';

import { darkSlateGray } from '../config';
import { handlesOf, type Handle } from '../hooks/touch';
import { useEditorSelector } from '../hooks/useEditorStore';
import { selectSelectedEntities } from '../store/index';
import { cornerLook, cornerRadius } from './look';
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
	const looks = useMemo(() => new Map(selected.map((entity) => [entity.id, cornerLook(entity)])), [selected]);
	if (isDrawing) return null;

	return handlesOf(selected, { scale, edgeHandle: lastEdge }).map((handle) => {
		const isMiddle = handle.kind === 'middle';
		const { fill, stroke } = looks.get(handle.entityId)!;
		return (
			<Point
				key={`${handle.kind}-${handle.vertexId ?? handle.entityId}`}
				fill={isMiddle ? darkSlateGray : fill}
				stroke={isMiddle ? fill : stroke}
				position={handle}
				radius={isMiddle ? 5 : cornerRadius}
				strokeWidth={isMiddle ? 2 : 1.5}
				scale={1 / scale}
				onPointerDown={(ev) => onPointerDown(handle, ev)}
				isSelected={!isMiddle && handle.vertexId !== null && selectedCorners.has(handle.vertexId)}
			/>
		);
	});
};

export default Handles;
