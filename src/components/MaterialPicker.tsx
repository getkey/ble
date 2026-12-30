import React, { type ComponentType, type FunctionComponent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';

import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { useLayout, type LayoutKind } from '../hooks/useLayout';
import { useMaterialLabel } from '../hooks/useLabels';
import { pickMaterial } from '../store/index';
import { BlockType } from '../types/entity';
import { MATERIALS, Tool, materialFor, toolHasMaterial, type Material } from '../types/tool';
import { getLineColor, getStrokeColor, hexToString } from '../utils/color';
import Choice, { Option } from './Choice';
import { MaterialIcon } from './icons';
import { materialColors } from './look';
import { Panel, theme } from './ui';

/** Each in its material's colour, the picked one outlined and glowing like it is in the level */
const blockCss = `
	border-radius: 2px;
	border: 2px solid transparent;
	background: ${theme.raised};
	pointer-events: auto;

	${Object.entries(materialColors).map(([material, color]) => `&:has([value=${material}]) {
		background: ${hexToString(getStrokeColor(color))};
	}
	&:has([value=${material}]:checked) {
		border-color: ${hexToString(getLineColor(color))};
		box-shadow: 0 0 10px ${hexToString(getLineColor(color))}99;
	}`).join('\n')}
	&:has([value=paint]:checked) {
		border-color: ${theme.text};
	}
`;

/** Icons with their names beside them, in a list (desktop) or two columns (a phone held sideways) */
const List = styled.div`
	flex: none;
	display: flex;
	flex-direction: column;
	gap: 4px;

	& > :has([value=paint]) {
		margin-block-start: 6px;
	}
`;
const TwoColumns = styled.div`
	flex: none;
	display: grid;
	grid-template-columns: auto auto;
	gap: 4px;
`;
const NamedItem = styled(Option)`
	min-height: var(--ble-control);
	padding: 0 10px 0 6px;
	justify-content: flex-start;
	gap: 6px;
	white-space: nowrap;
	${blockCss}

	[dir=rtl] & {
		padding: 0 6px 0 10px;
	}
`;

/** Names under the icons, sharing a line (a phone held upright) */
const Line = styled.div`
	display: flex;
	gap: 4px;
	padding: 3px;
	overflow-x: auto;
`;
const StackedItem = styled(Option)`
	flex: 1 0 auto;
	min-width: 40px;
	height: 46px;
	padding: 0 2px;
	flex-direction: column;
	gap: 1px;
	font-size: 11px;
	white-space: nowrap;
	${blockCss}

	&:has([value=paint]) {
		margin-inline-start: 2px;
	}
`;

/** Icons only, in the selection bar */
const Icons = styled.div`
	flex: none;
	display: flex;
	gap: 4px;
`;
const IconItem = styled(Option)`
	flex: none;
	width: calc(var(--ble-control) - 2px);
	height: calc(var(--ble-control) - 2px);
	${blockCss}

	&:has([value=paint]) {
		margin-inline-start: 8px;
	}
`;

type Dress = { Group: ComponentType<{ role: 'radiogroup'; 'aria-label': string; children: ReactNode }>; Item: typeof Option; named: boolean };
const dress: Record<'list' | 'columns' | 'line' | 'icons', Dress> = {
	list: { Group: List, Item: NamedItem, named: true },
	columns: { Group: TwoColumns, Item: NamedItem, named: true },
	line: { Group: Line, Item: StackedItem, named: true },
	icons: { Group: Icons, Item: IconItem, named: false },
};

type Props = {
	look: keyof typeof dress;
	/** null: the selected shapes differ */
	value: Material | null;
	withPaint: boolean;
	onChange: (material: Material) => void;
};

export const MaterialChoice: FunctionComponent<Props> = ({ look, value, withPaint, onChange }) => {
	const { t } = useTranslation();
	const label = useMaterialLabel();
	const { Group, Item, named } = dress[look];
	const options = MATERIALS.filter((material) => withPaint || material !== 'paint').map((material) => ({
		value: material,
		label: label(material),
		content: (
			<>
				{material !== BlockType.normal && <MaterialIcon material={material} />}
				{named && <span>{label(material)}</span>}
			</>
		),
	}));
	return <Choice<Material> label={t('materials')} options={options} value={value} onChange={onChange} Group={Group} Item={Item} />;
};

const looks: Record<LayoutKind, Props['look']> = { desktop: 'list', sideways: 'columns', upright: 'line' };

/** What the next shape is made of, beside the tools while one that draws shapes is active */
const MaterialPicker: FunctionComponent = () => {
	const dispatch = useEditorDispatch();
	const { layout } = useLayout();
	const tool = useEditorSelector((state) => state.editor.tool);
	const material = useEditorSelector((state) => state.editor.material);
	// on phones the selection bar shows the materials of the shape just drawn, and sets the next one's too
	const inSelectionBar = useEditorSelector((state) => state.editor.selectionIds.length > 0 && state.editor.draft === null);
	const addingCorners = useEditorSelector((state) => state.editor.draft !== null && state.editor.draft.entity === null);
	if (!toolHasMaterial(tool) || addingCorners || (layout !== 'desktop' && inSelectionBar)) return null;

	const choice = (
		<MaterialChoice
			look={looks[layout]}
			value={materialFor(tool, material)}
			withPaint={tool !== Tool.circle}
			onChange={(next) => dispatch(pickMaterial(next))}
		/>
	);
	return layout === 'upright' ? <Panel className="upright">{choice}</Panel> : choice;
};

export default MaterialPicker;
