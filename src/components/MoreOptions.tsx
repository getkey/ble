import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { useLayout } from '../hooks/useLayout';
import { reorderEntities } from '../store/levelSlice';
import type { EditorEntity } from '../store/types';
import AngleParam from './AngleParam';
import FillColorParam from './FillColorParam';
import { Icon } from './icons';
import OpacityParam from './OpacityParam';
import RadiusParam from './RadiusParam';
import StaticChoice from './StaticChoice';
import TextParam from './TextParam';
import TextureMirroringParam from './TextureMirroringParam';
import { Panel, TextButton, theme } from './ui';
import ZOrderParam from './ZOrderParam';

const Drawer = styled(Panel)`
	flex: 0 1 auto;
	min-height: 0;
	width: 320px;
	max-width: 100%;
	padding: 6px 10px;
	overflow-y: auto;
	display: flex;
	flex-direction: column;
	gap: 4px;
	border-color: ${theme.accent};

	/* at the side, where it leaves the middle of the level in view (upright there's only room above the bar) */
	&.desktop, &.sideways {
		position: absolute;
		inset-inline-end: 0;
		top: 0;
		width: 250px;
		max-height: calc(100% - var(--ble-control) - 20px);
	}
	&.desktop {
		/* under the grid's controls */
		top: calc(var(--ble-control) + 12px);
		width: 230px;
		max-height: calc(100% - 2 * var(--ble-control) - 40px);
	}

	& > * {
		flex: none;
	}
`;

const Side = styled.div`
	display: flex;
	flex-wrap: wrap;
	gap: 6px;

	& > * {
		flex: 1 0 auto;
	}
`;

/** What the selection bar has no room for: the options of one thing, and on phones the order of any selection */
const MoreOptions: FunctionComponent<{ selected: EditorEntity[] }> = ({ selected }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();
	const { layout } = useLayout();
	const entity = selected.length === 1 ? selected[0]! : null;
	const ids = selected.map((e) => e.id);

	return (
		<Drawer className={layout} role="group" aria-label={t('more_options')}>
			{entity?.kind === 'hoppi' && <StaticChoice ids={ids} isStatic={entity.params.isStatic} />}
			{entity?.kind === 'text' && <TextParam entityId={entity.id} params={entity.params} />}
			{entity?.kind === 'ball' && <RadiusParam entityId={entity.id} radius={entity.params.radius} />}
			{entity?.kind === 'door' && <TextureMirroringParam entityId={entity.id} rightFacing={entity.params.rightFacing} />}
			{entity && 'fillColor' in entity.params && <FillColorParam entityId={entity.id} fillColor={entity.params.fillColor} />}
			{entity && 'opacity' in entity.params && <OpacityParam entityId={entity.id} opacity={entity.params.opacity} />}
			{entity && 'angle' in entity.params && <AngleParam entityId={entity.id} angle={entity.params.angle} />}
			{layout !== 'desktop' && (
				<Side>
					<TextButton type="button" onClick={() => dispatch(reorderEntities({ ids, to: 'front' }))}>
						<Icon name="front" />
						{t('to_front')}
					</TextButton>
					<TextButton type="button" onClick={() => dispatch(reorderEntities({ ids, to: 'back' }))}>
						<Icon name="back" />
						{t('to_back')}
					</TextButton>
				</Side>
			)}
			{entity && <ZOrderParam entity={entity} />}
		</Drawer>
	);
};

export default MoreOptions;
