/** The look shared by the editor's bars: the game's black cards with cyan outlines, and pink for what to press next */

import { css } from '@emotion/react';
import styled from '@emotion/styled';

export const theme = {
	panel: 'rgba(4, 9, 9, 0.92)',
	field: '#121f1f',
	raised: '#1e3333',
	line: '#2f4a4a',
	/** the game's outline of a card that isn't lit up */
	cardLine: '#5a6b6b',
	text: '#ffffff',
	muted: '#a9c0c0',
	primary: '#00ffff',
	onPrimary: '#0b1414',
	accent: '#ec407a',
	/** around what's lit up */
	glow: '0 0 0.7em rgba(0, 224, 224, 0.65)',
	accentGlow: '0 0 0.9em rgba(236, 64, 122, 0.8)',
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
	border-radius: 4px;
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
	border: 2px solid ${theme.primary};
	border-radius: 6px;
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
	border: 2px solid ${({ look }) => (look === 'primary' ? theme.accent : look === 'danger' ? 'transparent' : theme.primary)};
	background: ${({ look }) => (look === 'primary' ? theme.accent : look === 'danger' ? 'transparent' : theme.field)};
	color: ${({ look }) => (look === 'primary' ? theme.text : look === 'danger' ? theme.danger : theme.primary)};
	font-weight: ${({ look }) => (look === 'primary' ? 600 : 'inherit')};
	box-shadow: ${({ look }) => (look === 'primary' ? theme.accentGlow : 'none')};
`;

export const fieldCss = css`
	box-sizing: border-box;
	min-height: var(--ble-control);
	padding: 0 8px;
	border: 2px solid ${theme.line};
	border-radius: 4px;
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
