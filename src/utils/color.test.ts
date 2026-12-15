import { expect, test } from 'vitest';

import { cssRgb, darkerRgb, getLineColor, getStrokeColor, hexToString } from './color';

// what d3-color gave, which the editor used before
const expected: Array<[number, string, string, string]> = [
	[0xec407a, '#503038', '#ff82b2', 'rgb(181, 49, 93)'],
	[0x00ffff, '#215a5a', '#7effff', 'rgb(0, 195, 195)'],
	[0xffffff, '#505a5a', '#ffffff', 'rgb(195, 195, 195)'],
	[0x000000, '#0f1818', '#343434', 'rgb(0, 0, 0)'],
	[0xffff00, '#535a29', '#ffff66', 'rgb(195, 195, 0)'],
];

test.each(expected)('colours derived from %i', (color, stroke, line, darker) => {
	expect(hexToString(getStrokeColor(color))).toBe(stroke);
	expect(hexToString(getLineColor(color))).toBe(line);
	expect(cssRgb(darkerRgb(color, 0.75))).toBe(darker);
});

test('cssRgb with transparency', () => {
	expect(cssRgb(0xec407a, 0.3)).toBe('rgba(236, 64, 122, 0.3)');
});
