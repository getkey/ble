import React, { memo, useMemo, type FunctionComponent } from 'react';
import type { FederatedPointerEvent } from 'pixi.js';

import { useCanvasPointerHandlers } from '../hooks/useEditorInteractions';
import { useEditorSelector } from '../hooks/useEditorStore';
import { isPolygonValidAfterMerge } from '../store/geometry';
import type { DrawDraft } from '../store/editorSlice';
import { selectLevel } from '../store/index';
import type { EditorEntity } from '../store/types';
import Circle from './Circle';
import Door from './Door';
import DrawPreview, { DrawBoxPreview } from './DrawPreview';
import Handles from './Handles';
import Hoppi from './Hoppi';
import Level from './Level';
import OtherCorners from './OtherCorners';
import Point from './Point';
import Polygon from './Polygon';
import ProgressiveText from './ProgressiveText';
import SelectionBox from './SelectionBox';
import SelectionOutlines from './SelectionOutlines';
import { cornerColor, cornerRadius, materialColors } from './look';
import './pixiExtend';

/** The polygon being drawn: rendered from the draft (not the level), translucent, without the invalid texture. */
const DraftPolygon: FunctionComponent<{
	draft: DrawDraft;
	entities: ReadonlyArray<EditorEntity>;
	onEntityPointerDown: (entityId: string, ev: FederatedPointerEvent) => void;
}> = ({ draft, entities, onEntityPointerDown }) => {
	const scale = useEditorSelector((state) => state.editor.scale);
	const entity = draft.entity ?? entities.find((e) => e.id === draft.entityId);
	if (!entity || (entity.kind !== 'block' && entity.kind !== 'paint')) return null;
	// pressing a corner is found by where it is (placementPoint)
	const onPointerDown = (ev: FederatedPointerEvent): void => onEntityPointerDown(draft.entityId, ev);
	return (
		<pixiContainer>
			<Polygon
				showInvalidTexture={false}
				isPaint={entity.kind === 'paint'}
				fill={entity.kind === 'block' ? materialColors[entity.type] : entity.params.fillColor}
				alpha={(entity.kind === 'paint' ? entity.params.opacity : 1) * 0.7}
				points={draft.vertices}
				onPointerDown={onPointerDown}
			/>
			{draft.vertices.map((vertex) => (
				<Point
					key={vertex.id}
					fill={cornerColor}
					stroke={0xffffff}
					position={vertex}
					radius={cornerRadius}
					strokeWidth={1}
					scale={1 / scale}
					onPointerDown={onPointerDown}
					isSelected={false}
				/>
			))}
		</pixiContainer>
	);
};

type EntityViewProps = {
	entity: EditorEntity;
	/** the polygon being edited: drawn by the draft instead */
	hidden: boolean;
	onEntityPointerDown: (entityId: string, ev: FederatedPointerEvent) => void;
};

/**
 * One entity. Memoized: while dragging, only the moved entities re-render (the level keeps the other entity objects
 * as they were, and the handlers are stable).
 */
const EntityView: FunctionComponent<EntityViewProps> = memo(({
	entity,
	hidden,
	onEntityPointerDown,
}) => {
	const vertices = entity.kind === 'block' || entity.kind === 'paint' ? entity.params.vertices : null;
	const isValid = useMemo(() => vertices === null || isPolygonValidAfterMerge(vertices), [vertices]);
	const onPointerDown = (ev: FederatedPointerEvent) => onEntityPointerDown(entity.id, ev);

	switch (entity.kind) {
		case 'door': {
			const { x, y, angle, rightFacing } = entity.params;
			return <Door x={x} y={y} rotation={angle} rightFacing={rightFacing} onPointerDown={onPointerDown} />;
		}
		case 'block':
			if (hidden) return null;
			return (
				<Polygon
					showInvalidTexture={!isValid}
					isPaint={false}
					fill={materialColors[entity.type]}
					points={entity.params.vertices}
					onPointerDown={onPointerDown}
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
				<Polygon
					showInvalidTexture={!isValid}
					isPaint
					fill={entity.params.fillColor}
					alpha={entity.params.opacity}
					points={entity.params.vertices}
					onPointerDown={onPointerDown}
				/>
			);
	}
});
EntityView.displayName = 'EntityView';

const PixiApp: FunctionComponent = () => {
	const entities = useEditorSelector((state) => selectLevel(state).entities);
	const selectionBox = useEditorSelector((state) => state.editor.selectionBox);
	const draft = useEditorSelector((state) => state.editor.draft);

	const { onEntityPointerDown, onHandlePointerDown, onBackgroundPointerDown } = useCanvasPointerHandlers();

	return (
		<Level onBackgroundPointerDown={onBackgroundPointerDown}>
			<SelectionOutlines />
			{entities.map((entity) => (
				<EntityView
					key={entity.id}
					entity={entity}
					hidden={entity.id === draft?.entityId}
					onEntityPointerDown={onEntityPointerDown}
				/>
			))}
			<OtherCorners />
			<Handles onPointerDown={onHandlePointerDown} />
			{draft && <DraftPolygon draft={draft} entities={entities} onEntityPointerDown={onEntityPointerDown} />}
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
