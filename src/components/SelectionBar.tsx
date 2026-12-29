import React, { Fragment, useState, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';

import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { useLayout } from '../hooks/useLayout';
import { setMaterial, setSelectSeveral } from '../store/editorSlice';
import { entityLabelKey, isPolygonEntity } from '../store/geometry';
import { commonMaterial, commonStatic, duplicateSelection, removeVerticesChecked, selectSelectedEntities, startAddingCorners } from '../store/index';
import { removeEntities, reorderEntities, setEntitiesMaterial } from '../store/levelSlice';
import type { EditorEntity } from '../store/types';
import { toolHasMaterial } from '../types/tool';
import DestinationParam from './DestinationParam';
import HoppiParam from './HoppiParam';
import { Icon } from './icons';
import { MaterialChoice } from './MaterialPicker';
import MoreOptions from './MoreOptions';
import StaticChoice from './StaticChoice';
import { TextField } from './TextParam';
import { Divider, IconButton, Panel, TextButton, theme } from './ui';

const Bar = styled(Panel)`
	flex: none;
	max-width: 100%;
	display: flex;
	align-items: center;
	gap: 4px;
	border-color: ${theme.accent};

	&.upright {
		width: 100%;
		flex-direction: column;
		align-items: stretch;
	}
`;

/** The options, scrolling when they don't fit; the buttons beside them always stay in view */
const Options = styled.div`
	flex: 1 1 auto;
	min-width: 0;
	max-height: 40vh;
	overflow: auto;
	display: flex;
	align-items: safe center;
	gap: 6px;

	.sideways & {
		overflow: auto hidden;
	}
`;

const Actions = styled.div`
	flex: none;
	min-width: 0;
	display: flex;
	align-items: center;
	gap: 2px;

	.upright > & {
		justify-content: flex-end;
	}
`;

/** On a phone held upright: the options and what must stay beside them */
const TopLine = styled.div`
	flex: none;
	display: flex;
	align-items: center;
	gap: 2px;
`;

const Name = styled.div`
	flex: none;
	max-width: 100%;
	padding: 0 8px;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-weight: 600;

	.upright & {
		flex: 1 1 0;
		min-width: 0;
		padding: 0 4px;
		/* two short lines rather than one cut off */
		white-space: normal;
		font-size: 12px;
		line-height: 1.2;
	}
`;

const AddCornersButton = styled(TextButton)`
	gap: 6px;
	padding: 0 10px 0 8px;
	color: ${theme.primary};
`;

/** What matters most about the selection: its material, Hoppi's ammo, where a door leads, what a text says */
const MainOption: FunctionComponent<{ selected: EditorEntity[]; ids: string[] }> = ({ selected, ids }) => {
	const dispatch = useEditorDispatch();
	const { layout } = useLayout();
	const drawing = useEditorSelector((state) => toolHasMaterial(state.editor.tool));
	const material = commonMaterial(selected);

	if (material !== undefined) {
		return (
			<MaterialChoice
				look={layout === 'upright' ? 'line' : 'icons'}
				value={material}
				withPaint={!selected.some((entity) => entity.kind === 'ball')}
				onChange={(next) => {
					dispatch(setEntitiesMaterial({ ids, material: next }));
					// on phones this is the only choice of material in view while drawing: the next shape gets it too
					if (drawing && layout !== 'desktop') dispatch(setMaterial(next));
				}}
			/>
		);
	}
	if (selected.length !== 1) return null;
	const entity = selected[0]!;
	switch (entity.kind) {
		case 'hoppi':
			return <HoppiParam key={entity.id} hoppi={entity} />;
		case 'door':
			return <DestinationParam key={entity.id} entityId={entity.id} destination={entity.params.destination} />;
		case 'text':
			return <TextField key={entity.id} entityId={entity.id} params={entity.params} />;
		default:
			return null;
	}
};

/** Everything about the selected objects, always in the same place at the bottom */
const SelectionBar: FunctionComponent = () => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();
	const { layout, touch } = useLayout();
	const selected = useEditorSelector(selectSelectedEntities);
	const cornerIds = useEditorSelector((state) => state.editor.vertexSelectionIds);
	const selectSeveral = useEditorSelector((state) => state.editor.selectSeveral);
	const selecting = useEditorSelector((state) => !toolHasMaterial(state.editor.tool));
	const [moreOpen, setMoreOpen] = useState(false);
	// a new selection starts with More options closed
	const [shownId, setShownId] = useState(selected[0]?.id);
	if (selected[0]?.id !== shownId) {
		setShownId(selected[0]?.id);
		setMoreOpen(false);
	}

	const single = selected.length === 1 ? selected[0]! : null;
	const isStatic = commonStatic(selected);
	const ids = selected.map((entity) => entity.id);
	const hasMore = single !== null || layout !== 'desktop';
	const name = single ? t(entityLabelKey(single)) : t('entities_selected', { count: selected.length });
	const upright = layout === 'upright';
	// a Hoppi's is under More options: it's loose in nearly every level
	// and next to Delete corner there's no room for it upright
	const showStatic = isStatic !== undefined && single?.kind !== 'hoppi' && !(upright && cornerIds.length > 0);
	const isPolygon = single !== null && isPolygonEntity(single);
	const showOptions = single !== null || commonMaterial(selected) !== undefined;

	const options = (showOptions || layout === 'sideways') && (
		<Options>
			{/* scrolls away with them where there's no room for both */}
			{layout === 'sideways' && <Name>{name}</Name>}
			<MainOption selected={selected} ids={ids} />
		</Options>
	);
	const AddButton = layout === 'desktop' ? AddCornersButton : IconButton;
	const addCorners = isPolygon && (
		<AddButton type="button" aria-label={t('add_corners')} title={t('add_corners')} onClick={() => dispatch(startAddingCorners(single.id))}>
			<Icon name="add_corners" />
			{layout === 'desktop' && t('add_corners')}
		</AddButton>
	);

	return (
		<Fragment>
			{moreOpen && hasMore && <MoreOptions selected={selected} />}
			<Bar className={upright ? 'upright' : undefined} role="group" aria-label={name}>
				{layout === 'desktop' && <Name>{name}</Name>}
				{upright ? showOptions && <TopLine>{options}{addCorners}</TopLine> : options}
				<Actions>
					{upright && cornerIds.length === 0 && <Name>{name}</Name>}
					{!upright && addCorners}
					{cornerIds.length > 0 && (
						<TextButton type="button" look="danger" onClick={() => dispatch(removeVerticesChecked(cornerIds))}>
							{t('delete_corner')}
						</TextButton>
					)}
					{showStatic && <StaticChoice ids={ids} isStatic={isStatic} />}
					{!upright && <Divider />}
					{touch && selecting && (
						<IconButton
							type="button"
							aria-pressed={selectSeveral}
							aria-label={t('select_several')}
							title={t('select_several')}
							onClick={() => dispatch(setSelectSeveral(!selectSeveral))}
						>
							<Icon name="several" />
						</IconButton>
					)}
					<IconButton type="button" aria-label={t('duplicate')} title={t('duplicate')} onClick={() => dispatch(duplicateSelection())}>
						<Icon name="duplicate" />
					</IconButton>
					{layout === 'desktop' && (
						<Fragment>
							<IconButton type="button" aria-label={t('to_front')} title={t('to_front')} onClick={() => dispatch(reorderEntities({ ids, to: 'front' }))}>
								<Icon name="front" />
							</IconButton>
							<IconButton type="button" aria-label={t('to_back')} title={t('to_back')} onClick={() => dispatch(reorderEntities({ ids, to: 'back' }))}>
								<Icon name="back" />
							</IconButton>
						</Fragment>
					)}
					{hasMore && (
						<IconButton
							type="button"
							aria-expanded={moreOpen}
							aria-pressed={moreOpen}
							aria-label={t('more_options')}
							title={t('more_options')}
							onClick={() => setMoreOpen(!moreOpen)}
						>
							<Icon name="more" />
						</IconButton>
					)}
					<IconButton type="button" danger aria-label={t('delete')} title={t('delete')} onClick={() => dispatch(removeEntities(ids))}>
						<Icon name="delete" />
					</IconButton>
				</Actions>
			</Bar>
		</Fragment>
	);
};

export default SelectionBar;
