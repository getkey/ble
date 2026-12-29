import React, { memo, useMemo, type FunctionComponent } from 'react';
import type { FederatedPointerEvent } from 'pixi.js';

import { useCanvasPointerHandlers } from '../hooks/useEditorInteractions';
import { useEditorSelector } from '../hooks/useEditorStore';
import { entityAsAabb, isPolygonValidAfterMerge } from '../store/geometry';
import type { DrawDraft } from '../store/editorSlice';
import { selectLevel } from '../store/index';
import type { EditorEntity } from '../store/types';
import { Tool } from '../types/tool';
import Circle from './Circle';
import Door from './Door';
import DrawPreview, { DrawBoxPreview } from './DrawPreview';
import Hoppi from './Hoppi';
import Level from './Level';
import ModifiablePolygon from './ModifiablePolygon';
import ProgressiveText from './ProgressiveText';
import SelectionAabb from './SelectionAabb';
import SelectionBox from './SelectionBox';
import { materialColors } from './look';
import './pixiExtend';

/** The polygon being drawn: rendered from the draft (not the level), translucent, without the invalid texture. */
const DraftPolygon: FunctionComponent<{
	draft: DrawDraft;
	entities: ReadonlyArray<EditorEntity>;
	vertexSelectionSet: ReadonlySet<string>;
	onVertexPointerDown: (entityId: string, vertexId: string, ev: FederatedPointerEvent) => void;
	onEntityPointerDown: (entityId: string, ev: FederatedPointerEvent) => void;
}> = ({ draft, entities, vertexSelectionSet, onVertexPointerDown, onEntityPointerDown }) => {
	const entity = draft.entity ?? entities.find((e) => e.id === draft.entityId);
	const points = useMemo(() => draft.vertices.map((vertex) => ({
		point: { x: vertex.x, y: vertex.y },
		isSelected: vertexSelectionSet.has(vertex.id),
		id: vertex.id,
	})), [draft.vertices, vertexSelectionSet]);
	if (!entity || (entity.kind !== 'block' && entity.kind !== 'paint')) return null;
	const fill = entity.kind === 'block' ? materialColors[entity.type] : entity.params.fillColor;
	const opacity = entity.kind === 'paint' ? entity.params.opacity : 1;
	return (
		<ModifiablePolygon
			isValid
			isPaint={entity.kind === 'paint'}
			showCorners
			fill={fill}
			alpha={opacity * 0.7}
			points={points}
			onVertexPointerDown={(ev, vertexId) => onVertexPointerDown(draft.entityId, vertexId, ev)}
			onPolygonPointerDown={(ev) => onEntityPointerDown(draft.entityId, ev)}
		/>
	);
};

type EntityViewProps = {
	entity: EditorEntity;
	/** the polygon being edited: drawn by the draft instead */
	hidden: boolean;
	showCorners: boolean;
	vertexSelectionSet: ReadonlySet<string>;
	onVertexPointerDown: (entityId: string, vertexId: string, ev: FederatedPointerEvent) => void;
	onEntityPointerDown: (entityId: string, ev: FederatedPointerEvent) => void;
};

/** A polygon's vertex handles, and whether it is drawn as invalid: only recomputed when the polygon changes */
function usePolygonView(entity: EditorEntity, vertexSelectionSet: ReadonlySet<string>) {
	const vertices = entity.kind === 'block' || entity.kind === 'paint' ? entity.params.vertices : null;
	const points = useMemo(() => (vertices ?? []).map((vertex) => ({
		point: { x: vertex.x, y: vertex.y },
		isSelected: vertexSelectionSet.has(vertex.id),
		id: vertex.id,
	})), [vertices, vertexSelectionSet]);
	const isValid = useMemo(() => vertices === null || isPolygonValidAfterMerge(vertices), [vertices]);
	return { points, isValid };
}

/**
 * One entity. Memoized: while dragging, only the moved entities re-render (the level keeps the other entity objects
 * as they were, and the handlers are stable).
 */
const EntityView: FunctionComponent<EntityViewProps> = memo(({
	entity,
	hidden,
	showCorners,
	vertexSelectionSet,
	onVertexPointerDown,
	onEntityPointerDown,
}) => {
	const { points, isValid } = usePolygonView(entity, vertexSelectionSet);
	const onPointerDown = (ev: FederatedPointerEvent) => onEntityPointerDown(entity.id, ev);
	const onVertexDown = (ev: FederatedPointerEvent, vertexId: string) => onVertexPointerDown(entity.id, vertexId, ev);

	switch (entity.kind) {
		case 'door': {
			const { x, y, angle, rightFacing } = entity.params;
			return <Door x={x} y={y} rotation={angle} rightFacing={rightFacing} onPointerDown={onPointerDown} />;
		}
		case 'block':
			if (hidden) return null;
			return (
				<ModifiablePolygon
					isValid={isValid}
					isPaint={false}
					showCorners={showCorners}
					fill={materialColors[entity.type]}
					points={points}
					onVertexPointerDown={onVertexDown}
					onPolygonPointerDown={onPointerDown}
				/>
			);
		case 'ball': {
			const { x, y, radius } = entity.params;
			return <Circle fill={materialColors[entity.type]} x={x} y={y} radius={radius} onPointerDown={onPointerDown} />;
		}
		case 'hoppi': {
			const { x, y, angle } = entity.params;
			return <Hoppi x={x} y={y} rotation={angle} onPointerDown={onPointerDown} />;
		}
		case 'text': {
			const { x, y, copy, anchor, angle, fillColor, opacity, align, fontSize } = entity.params;
			return (
				<ProgressiveText
					x={x}
					y={y}
					text={copy.en ?? ''}
					anchor={anchor}
					fillColor={fillColor}
					rotation={angle}
					alpha={opacity}
					align={align}
					fontSize={fontSize}
					onPointerDown={onPointerDown}
				/>
			);
		}
		case 'paint':
			if (hidden) return null;
			return (
				<ModifiablePolygon
					isValid={isValid}
					isPaint
					showCorners={showCorners}
					fill={entity.params.fillColor}
					alpha={entity.params.opacity}
					points={points}
					onVertexPointerDown={onVertexDown}
					onPolygonPointerDown={onPointerDown}
				/>
			);
	}
});
EntityView.displayName = 'EntityView';

const PixiApp: FunctionComponent = () => {
	const entities = useEditorSelector((state) => selectLevel(state).entities);
	const selectionIds = useEditorSelector((state) => state.editor.selectionIds);
	const vertexSelectionIds = useEditorSelector((state) => state.editor.vertexSelectionIds);
	const selectionBox = useEditorSelector((state) => state.editor.selectionBox);
	const draft = useEditorSelector((state) => state.editor.draft);

	// drawing corner by corner can take the corners of other shapes
	const allCorners = useEditorSelector((state) => state.editor.tool === Tool.shape || state.editor.draft !== null);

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
			{entities.map((entity) => (
				<EntityView
					key={entity.id}
					entity={entity}
					hidden={entity.id === draft?.entityId}
					showCorners={allCorners || selectionSet.has(entity.id)}
					vertexSelectionSet={vertexSelectionSet}
					onEntityPointerDown={onEntityPointerDown}
					onVertexPointerDown={onVertexPointerDown}
				/>
			))}
			{draft && <DraftPolygon draft={draft} entities={entities} vertexSelectionSet={vertexSelectionSet} onVertexPointerDown={onVertexPointerDown} onEntityPointerDown={onEntityPointerDown} />}
			<DrawBoxPreview />
			<DrawPreview />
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
