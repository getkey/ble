import React, { useMemo, type FunctionComponent } from 'react';

import { useCanvasPointerHandlers } from '../hooks/useEditorInteractions';
import { useEditorSelector } from '../hooks/useEditorStore';
import { entityAsAabb, isPolygonValid } from '../store/geometry';
import { selectLevel } from '../store/index';
import Circle from './Circle';
import Door from './Door';
import Hoppi from './Hoppi';
import Level from './Level';
import ModifiablePolygon from './ModifiablePolygon';
import ProgressiveText from './ProgressiveText';
import SelectionAabb from './SelectionAabb';
import SelectionBox from './SelectionBox';
import './pixiExtend';

const entityColors = {
	deadly: 0xff0000, // red
	breakable: 0x8000ff, // purple
	normal: 0xffffff, // white
	ice: 0x00ffff, // cyan
	bouncy: 0xff9900, // orange
} as const;

const PixiApp: FunctionComponent = () => {
	const entities = useEditorSelector((state) => selectLevel(state).entities);
	const selectionIds = useEditorSelector((state) => state.editor.selectionIds);
	const vertexSelectionIds = useEditorSelector((state) => state.editor.vertexSelectionIds);
	const selectionBox = useEditorSelector((state) => state.editor.selectionBox);

	const { onEntityPointerDown, onVertexPointerDown, onBackgroundPointerDown } = useCanvasPointerHandlers();

	const selectionSet = useMemo(() => new Set(selectionIds), [selectionIds]);
	const vertexSelectionSet = useMemo(() => new Set(vertexSelectionIds), [vertexSelectionIds]);

	return (
		<Level onBackgroundPointerDown={onBackgroundPointerDown}>
			{entities.map((entity) => {
				if (!selectionSet.has(entity.id)) return null;
				const aabb = entityAsAabb(entity);
				return (
					<SelectionAabb
						key={`aabb-${entity.id}`}
						aabb={aabb}
						x={aabb.pos.x + aabb.w / 2}
						y={aabb.pos.y + aabb.h / 2}
					/>
				);
			})}
			{entities.map((entity) => {
				switch (entity.kind) {
					case 'door': {
						const { x, y, angle, rightFacing } = entity.params;
						return (
							<Door
								key={entity.id}
								x={x}
								y={y}
								rotation={angle}
								rightFacing={rightFacing}
								onPointerDown={(ev) => onEntityPointerDown(entity.id, ev)}
							/>
						);
					}
					case 'block': {
						const { vertices } = entity.params;
						const points = vertices.map((vertex) => ({
							point: { x: vertex.x, y: vertex.y },
							isSelected: vertexSelectionSet.has(vertex.id),
							id: vertex.id,
						}));
						return (
							<ModifiablePolygon
								key={entity.id}
								isValid={isPolygonValid(vertices)}
								fill={entityColors[entity.type]}
								points={points}
								onVertexPointerDown={(ev, vertexId) => onVertexPointerDown(entity.id, vertexId, ev)}
								onPolygonPointerDown={(ev) => onEntityPointerDown(entity.id, ev)}
							/>
						);
					}
					case 'ball': {
						const { x, y, radius } = entity.params;
						return (
							<Circle
								key={entity.id}
								fill={entityColors[entity.type]}
								x={x}
								y={y}
								radius={radius}
								onPointerDown={(ev) => onEntityPointerDown(entity.id, ev)}
							/>
						);
					}
					case 'hoppi': {
						const { x, y, angle } = entity.params;
						return (
							<Hoppi
								key={entity.id}
								x={x}
								y={y}
								rotation={angle}
								onPointerDown={(ev) => onEntityPointerDown(entity.id, ev)}
							/>
						);
					}
					case 'text': {
						const { x, y, copy, anchor, angle, fillColor, opacity, align, fontSize } = entity.params;
						return (
							<ProgressiveText
								key={entity.id}
								x={x}
								y={y}
								text={copy.en ?? ''}
								anchor={anchor}
								fillColor={fillColor}
								rotation={angle}
								alpha={opacity}
								align={align}
								fontSize={fontSize}
								onPointerDown={(ev) => onEntityPointerDown(entity.id, ev)}
							/>
						);
					}
					case 'paint': {
						const { vertices, opacity, fillColor } = entity.params;
						const points = vertices.map((vertex) => ({
							point: { x: vertex.x, y: vertex.y },
							isSelected: vertexSelectionSet.has(vertex.id),
							id: vertex.id,
						}));
						return (
							<ModifiablePolygon
								key={entity.id}
								isValid={isPolygonValid(vertices)}
								fill={fillColor}
								alpha={opacity}
								points={points}
								onVertexPointerDown={(ev, vertexId) => onVertexPointerDown(entity.id, vertexId, ev)}
								onPolygonPointerDown={(ev) => onEntityPointerDown(entity.id, ev)}
							/>
						);
					}
				}
			})}
			{selectionBox && (
				<SelectionBox
					x={selectionBox.start.x}
					y={selectionBox.start.y}
					width={selectionBox.end.x - selectionBox.start.x}
					height={selectionBox.end.y - selectionBox.start.y}
				/>
			)}
		</Level>
	);
};

export default PixiApp;
