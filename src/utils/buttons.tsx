import { css } from '@emotion/react';
import { color } from 'd3-color';

import { darkSlateGray, primaryColor, selectColor } from '../config';
import { hexToString } from './color';

const accentColorStr = hexToString(selectColor);

const accentColorShadow = color(hexToString(selectColor))!;
accentColorShadow.opacity = 0.8;
const accentColorShadowStr = accentColorShadow.formatRgb();

const darkSlateGrayStr = hexToString(darkSlateGray);

const primaryColorShadow = color(hexToString(primaryColor))!;
primaryColorShadow.opacity = 0.3;
const primaryColorShadowStr = primaryColorShadow.formatRgb();

// has to be darkened to look good against a clear background
const primaryColorDarkStr = color(hexToString(primaryColor))!.darker(0.75).formatRgb();
const primaryColorDarkerStr = color(hexToString(primaryColor))!.darker(2).formatRgb();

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
	font-family: sans;
	box-shadow: 0 0 5px ${primaryColorShadowStr}, inset 0 0 5px ${primaryColorShadowStr};

	&:hover {
		transform: scale(1.05);
	}

	&:active {
		${activeButtonCss}
	}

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
