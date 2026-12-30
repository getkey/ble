import React, { useMemo, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';

import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { useLayout, type LayoutKind } from '../hooks/useLayout';
import { useToolLabel } from '../hooks/useLabels';
import { pickTool } from '../store/index';
import { TOOLS, TOOL_KEYS } from '../types/tool';
import Choice, { Option } from './Choice';
import { Icon } from './icons';
import { theme } from './ui';

const activeCss = `
	&:has(:checked) {
		border-color: ${theme.primary};
		background: ${theme.raised};
		box-shadow: ${theme.glow};
		color: ${theme.primary};
		font-weight: 600;
	}
`;

/** Like the game's list of levels: a card each, the one that's on lit up */
const cardCss = `
	border: 2px solid ${theme.cardLine};
	background: ${theme.panel};
	pointer-events: auto;
`;

const Column = styled.div`
	flex: none;
	width: 74px;
	display: flex;
	flex-direction: column;
	gap: 5px;
`;
const ColumnItem = styled(Option)`
	${cardCss}
	min-height: 50px;
	flex-direction: column;
	gap: 2px;
	font-size: 11px;
	text-align: center;
	line-height: 1.1;
	overflow-wrap: anywhere;
	${activeCss}
`;

const TwoColumns = styled.div`
	flex: none;
	display: grid;
	grid-template-columns: repeat(2, 46px);
	gap: 4px;
`;
const SquareItem = styled(Option)`
	${cardCss}
	height: 42px;
	${activeCss}
`;

/** At the very bottom of a phone held upright, above its home bar */
const Row = styled.div`
	position: relative;
	z-index: 1;
	flex: none;
	box-sizing: border-box;
	padding: 4px 4px max(4px, env(safe-area-inset-bottom));
	display: flex;
	gap: 2px;
	background: ${theme.onPrimary};
	border-top: 2px solid ${theme.raised};
`;
const RowItem = styled(Option)`
	flex: 1 1 40px;
	min-width: 0;
	height: 44px;
	border: 2px solid transparent;
	gap: 6px;
	font-size: 13px;

	&:has(:checked) {
		flex: 0 0 auto;
		padding: 0 10px;
	}
	& > span {
		display: none;
	}
	&:has(:checked) > span {
		display: inline;
	}
	${activeCss}
`;

const dress: Record<LayoutKind, { Group: typeof Column | typeof Row; Item: typeof Option }> = {
	desktop: { Group: Column, Item: ColumnItem },
	sideways: { Group: TwoColumns, Item: SquareItem },
	upright: { Group: Row, Item: RowItem },
};

/** What pressing on the level does */
const ToolRail: FunctionComponent = () => {
	const { t } = useTranslation();
	const label = useToolLabel();
	const dispatch = useEditorDispatch();
	const { layout } = useLayout();
	const tool = useEditorSelector((state) => state.editor.tool);
	const options = useMemo(() => TOOLS.map((value) => ({
		value,
		label: label(value),
		title: `${label(value)} (${TOOL_KEYS[value].toUpperCase()})`,
		content: (
			<>
				<Icon name={value} size={26} />
				{layout !== 'sideways' && <span>{label(value)}</span>}
			</>
		),
	})), [label, layout]);

	return <Choice label={t('tools')} options={options} value={tool} onChange={(next) => dispatch(pickTool(next))} {...dress[layout]} />;
};

export default ToolRail;
