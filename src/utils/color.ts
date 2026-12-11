import { lab } from 'd3-color';
import { interpolateLab } from 'd3-interpolate';

import { darkSlateGray } from '../config';

export function hexToString(color: number): string {
	return `#${(color & 0xffffff).toString(16).padStart(6, '0')}`;
}

export function stringToHex(hex: string): number {
	return parseInt(hex.replace(/^#/, ''), 16);
}

export function getStrokeColor(color: number): number {
	return stringToHex(
		lab(
			interpolateLab(
				hexToString(color),
				hexToString(darkSlateGray),
			)(0.7),
		).formatHex(),
	);
}

export function getLineColor(color: number): number {
	return stringToHex(
		lab(hexToString(color))
			.brighter(1.2)
			.formatHex(),
	);
}
