import { css } from '@emotion/react';
import styled from '@emotion/styled';

import { darkSlateGray, primaryColor, selectColor } from '../config';
import { cssRgb, darkerRgb, hexToString } from './color';

const accentColorStr = hexToString(selectColor);

const accentColorShadowStr = cssRgb(selectColor, 0.8);

const darkSlateGrayStr = hexToString(darkSlateGray);

const primaryColorShadowStr = cssRgb(primaryColor, 0.3);

// has to be darkened to look good against a clear background
const primaryColorDarkStr = cssRgb(darkerRgb(primaryColor, 0.75));
const primaryColorDarkerStr = cssRgb(darkerRgb(primaryColor, 2));

/** The keyboard focus, for anything focusable (browsers show it for keyboard use, not clicks) */
export const focusRingCss = css`
	&:focus-visible {
		outline: 2px solid ${accentColorStr};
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

export const activeButtonCss = css`
	background-color: ${primaryColorDarkStr};
	color: ${darkSlateGrayStr};
`;

export const buttonCss = css`
	border: 2px solid ${primaryColorDarkStr};
	margin: 5px;
	padding: 8px;
	font-size: 0.9em;
	color: ${primaryColorDarkerStr};
	background-color: transparent;
	border-radius: 4px;
	cursor: pointer;
	transition: background-color 0.1s, color 0.1s, transform 0.05s;
	font-family: inherit;
	box-shadow: 0 0 5px ${primaryColorShadowStr}, inset 0 0 5px ${primaryColorShadowStr};

	&:hover:not(:disabled) {
		transform: scale(1.05);
	}

	&:active:not(:disabled) {
		${activeButtonCss}
	}

	${focusRingCss}

	&:disabled {
		border-color: grey;
		color: grey;
		box-shadow: none;
	}
`;

export const primaryButtonCss = css`
	border-color: ${accentColorStr};
	color: ${accentColorStr};
	box-shadow: 0 0 5px ${accentColorShadowStr}, inset 0 0 5px ${accentColorShadowStr};
`;

/** The editor's standard button */
export const Button = styled.button`
	${buttonCss}
`;
