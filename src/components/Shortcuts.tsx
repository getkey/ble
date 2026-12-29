import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';

import { useToolLabel } from '../hooks/useLabels';
import { TOOLS, TOOL_KEYS } from '../types/tool';
import { isMac } from '../utils/event';
import Dialog from './Dialog';
import { theme } from './ui';

const Table = styled.table`
	width: 100%;
	border-collapse: collapse;

	th, td {
		padding: 5px 0;
		text-align: start;
		font-weight: 400;
	}
	td {
		color: ${theme.primary};
		text-align: end;
		white-space: nowrap;
	}
	tr + tr {
		border-top: 1px solid ${theme.raised};
	}
`;

const Shortcuts: FunctionComponent<{ onClose: () => void }> = ({ onClose }) => {
	const { t } = useTranslation();
	const toolLabel = useToolLabel();
	const mod = isMac() ? '⌘' : 'Ctrl';
	const rows: Array<[label: string, keys: string]> = [
		...TOOLS.map((tool): [string, string] => [toolLabel(tool), TOOL_KEYS[tool].toUpperCase()]),
		[t('sc_pan'), `${t('key_space')} + ${t('key_drag')}`],
		[t('sc_zoom'), `+  −  ${t('key_wheel')}`],
		[t('sc_add'), `Shift / ${mod} + ${t('key_click')}`],
		[t('sc_corners'), t('key_double_click')],
		[t('sc_nudge'), '← ↑ ↓ →'],
		[t('sc_nudge_fine'), 'Alt + ← ↑ ↓ →'],
		[t('sc_finish'), 'Enter'],
		[t('remove_last_corner'), 'Backspace'],
		[t('delete'), 'Delete'],
		[t('sc_escape'), 'Escape'],
		[t('undo'), `${mod} + Z`],
		[t('redo'), `${mod} + Shift + Z`],
		[t('select_all'), `${mod} + A`],
		[t('copy'), `${mod} + C`],
		[t('cut'), `${mod} + X`],
		[t('paste'), `${mod} + V`],
	];
	return (
		<Dialog title={t('shortcuts')} onClose={onClose}>
			<Table>
				<tbody>
					{rows.map(([label, keys]) => (
						<tr key={label}>
							<th scope="row">{label}</th>
							<td dir="ltr">{keys}</td>
						</tr>
					))}
				</tbody>
			</Table>
		</Dialog>
	);
};

export default Shortcuts;
