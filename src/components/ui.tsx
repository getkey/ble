/** The look shared by the editor's bars: the game's dark panels, cyan controls and pink accent */

import { css } from '@emotion/react';
import styled from '@emotion/styled';

export const theme = {
	panel: '#0b1414',
	field: '#121f1f',
	raised: '#1e3333',
	line: '#2f4a4a',
	text: '#ffffff',
	muted: '#a9c0c0',
	primary: '#00ffff',
	onPrimary: '#0b1414',
	accent: '#ec407a',
	accentStrong: '#d81b60',
	danger: '#ff8a8a',
} as const;

/** The keyboard focus, for anything focusable (browsers show it for keyboard use, not clicks) */
export const focusRingCss = css`
	&:focus-visible {
		outline: 2px solid ${theme.accent};
		outline-offset: 2px;
	}
`;

/** Hidden from sight, still focusable and read by screen readers (unlike display: none) */
export const visuallyHiddenCss = css`
	position: absolute;
	width: 1px;
	height: 1px;
	margin: -1px;
	padding: 0;
	border: 0;
	overflow: hidden;
	clip-path: inset(50%);
	white-space: nowrap;
`;

export const controlCss = css`
	box-sizing: border-box;
	border: 0;
	border-radius: 6px;
	background: transparent;
	color: ${theme.text};
	font: inherit;
	cursor: pointer;
	touch-action: manipulation;
	-webkit-tap-highlight-color: transparent;

	${focusRingCss}

	&:disabled, &[aria-disabled=true] {
		opacity: 0.4;
		cursor: default;
	}

	@media (hover: hover) {
		&:hover:not(:disabled, [aria-disabled=true]) {
			filter: brightness(1.25);
		}
	}
`;

export const Panel = styled.div`
	box-sizing: border-box;
	padding: 4px;
	background: ${theme.panel};
	border: 1px solid ${theme.line};
	border-radius: 8px;
	pointer-events: auto;
`;

export const IconButton = styled.button<{ danger?: boolean }>`
	${controlCss}
	flex: none;
	width: var(--ble-control);
	height: var(--ble-control);
	padding: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	color: ${({ danger }) => (danger ? theme.danger : theme.primary)};

	&[aria-pressed=true] {
		background: ${theme.primary};
		color: ${theme.onPrimary};
	}
`;

export const TextButton = styled.button<{ look?: 'primary' | 'danger' }>`
	${controlCss}
	flex: none;
	min-height: var(--ble-control);
	padding: 0 12px;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8px;
	white-space: nowrap;
	background: ${({ look }) => (look === 'primary' ? theme.primary : look === 'danger' ? 'transparent' : theme.raised)};
	color: ${({ look }) => (look === 'primary' ? theme.onPrimary : look === 'danger' ? theme.danger : theme.text)};
	font-weight: ${({ look }) => (look === 'primary' ? 600 : 'inherit')};
`;

export const fieldCss = css`
	box-sizing: border-box;
	min-height: var(--ble-control);
	padding: 0 8px;
	border: 1px solid ${theme.line};
	border-radius: 6px;
	background: ${theme.field};
	color: ${theme.text};
	font: inherit;

	${focusRingCss}
`;

export const Divider = styled.div`
	flex: none;
	width: 1px;
	height: 22px;
	margin: 0 3px;
	background: ${theme.line};
`;

/** A label and its field at the two ends of a line */
export const FieldRow = styled.label`
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	min-height: var(--ble-control);
`;

export const Checkbox = styled.input`
	width: 22px;
	height: 22px;
	margin: 0;

	${focusRingCss}
`;
