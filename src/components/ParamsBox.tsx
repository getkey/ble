import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTrashAlt } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { entityLabelKey, isPolygonEntity } from '../store/geometry';
import { selectSelectedEntities } from '../store/index';
import { removeEntities } from '../store/levelSlice';
import AngleParam from './AngleParam';
import Box from './Box';
import DangerButton from './DangerButton';
import DestinationParam from './DestinationParam';
import FillColorParam from './FillColorParam';
import HoppiParam from './HoppiParam';
import OpacityParam from './OpacityParam';
import RadiusParam from './RadiusParam';
import StaticParam from './StaticParam';
import TextParam from './TextParam';
import TextureMirroringParam from './TextureMirroringParam';
import VerticesParam from './VerticesParam';
import ZOrderParam from './ZOrderParam';

const ParamsBox: FunctionComponent = () => {
	const { t } = useTranslation();
	const selected = useEditorSelector(selectSelectedEntities);
	const dispatch = useEditorDispatch();

	if (selected.length === 0) return null;

	if (selected.length > 1) {
		return (
			<Box title={t('entities_selected', { count: selected.length })} />
		);
	}

	const selectedEntity = selected[0]!;

	function onDelete(): void {
		dispatch(removeEntities([selectedEntity.id]));
	}

	return (
		<Box title={t(entityLabelKey(selectedEntity))}>
			{selectedEntity.kind === 'hoppi' && (
				<HoppiParam hoppi={selectedEntity} />
			)}
			{selectedEntity.kind === 'text' && (
				<TextParam entityId={selectedEntity.id} params={selectedEntity.params} />
			)}
			{selectedEntity.kind === 'ball' && (
				<RadiusParam entityId={selectedEntity.id} radius={selectedEntity.params.radius} />
			)}
			{'isStatic' in selectedEntity.params && (
				<StaticParam entityId={selectedEntity.id} isStatic={selectedEntity.params.isStatic} />
			)}
			{'fillColor' in selectedEntity.params && (
				<FillColorParam entityId={selectedEntity.id} fillColor={selectedEntity.params.fillColor} />
			)}
			{'opacity' in selectedEntity.params && (
				<OpacityParam entityId={selectedEntity.id} opacity={selectedEntity.params.opacity} />
			)}
			{'angle' in selectedEntity.params && (
				<AngleParam entityId={selectedEntity.id} angle={selectedEntity.params.angle} />
			)}
			{selectedEntity.kind === 'door' && (
				<DestinationParam entityId={selectedEntity.id} destination={selectedEntity.params.destination} />
			)}
			{selectedEntity.kind === 'door' && (
				<TextureMirroringParam entityId={selectedEntity.id} rightFacing={selectedEntity.params.rightFacing} />
			)}
			<ZOrderParam entity={selectedEntity} />
			{isPolygonEntity(selectedEntity) && (
				<VerticesParam vertices={selectedEntity.params.vertices} />
			)}
			<DangerButton onClick={onDelete}>
				<FontAwesomeIcon icon={faTrashAlt} />
				&#32;
				{t('delete_entity')}
			</DangerButton>
		</Box>
	);
};

export default ParamsBox;
