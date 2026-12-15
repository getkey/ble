import { darkSlateGray } from '../config';

export function hexToString(color: number): string {
	return `#${(color & 0xffffff).toString(16).padStart(6, '0')}`;
}

export function stringToHex(hex: string): number {
	return parseInt(hex.replace(/^#/, ''), 16);
}

type Rgb = [number, number, number];
type Lab = [number, number, number];

function channels(color: number): Rgb {
	return [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff];
}

function fromChannels([r, g, b]: Rgb): number {
	const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value) || 0));
	return (byte(r) << 16) | (byte(g) << 8) | byte(b);
}

// CIELAB with a D50 white point, as d3-color computes it (which these colours were first made with)
const Xn = 0.96422;
const Zn = 0.82521;
const t0 = 4 / 29;
const t1 = 6 / 29;
const t2 = 3 * t1 * t1;
const t3 = t1 * t1 * t1;
/** how much lightness one step of `brighterLab` adds */
const K = 18;

const toLinear = (value: number) => ((value /= 255) <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const fromLinear = (value: number) => 255 * (value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055);
const xyzToLab = (t: number) => (t > t3 ? Math.cbrt(t) : t / t2 + t0);
const labToXyz = (t: number) => (t > t1 ? t * t * t : t2 * (t - t0));

function rgbToLab(color: number): Lab {
	const [r, g, b] = channels(color).map(toLinear) as Rgb;
	const y = xyzToLab(0.2225045 * r + 0.7168786 * g + 0.0606169 * b);
	const x = r === g && g === b ? y : xyzToLab((0.4360747 * r + 0.3850649 * g + 0.1430804 * b) / Xn);
	const z = r === g && g === b ? y : xyzToLab((0.0139322 * r + 0.0971045 * g + 0.7141733 * b) / Zn);
	return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function labToRgb([l, a, b]: Lab): number {
	const fy = (l + 16) / 116;
	const x = Xn * labToXyz(fy + a / 500);
	const y = labToXyz(fy);
	const z = Zn * labToXyz(fy - b / 200);
	return fromChannels([
		fromLinear(3.1338561 * x - 1.6168667 * y - 0.4906146 * z),
		fromLinear(-0.9787684 * x + 1.9161415 * y + 0.0334540 * z),
		fromLinear(0.0719453 * x - 0.2289914 * y + 1.4052427 * z),
	]);
}

/** `from` moved a fraction `t` of the way to `to`, through CIELAB (perceptually even) */
export function mixLab(from: number, to: number, t: number): number {
	const a = rgbToLab(from);
	const b = rgbToLab(to);
	return labToRgb([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
}

/** The colour with its CIELAB lightness raised by `k` steps */
export function brighterLab(color: number, k: number): number {
	const [l, a, b] = rgbToLab(color);
	return labToRgb([l + K * k, a, b]);
}

/** The colour with its RGB channels scaled down by 0.7 per step */
export function darkerRgb(color: number, k: number): number {
	const factor = 0.7 ** k;
	return fromChannels(channels(color).map((value) => value * factor) as Rgb);
}

/** A CSS colour: `rgb(r, g, b)`, or `rgba(r, g, b, alpha)` */
export function cssRgb(color: number, alpha = 1): string {
	const [r, g, b] = channels(color);
	return alpha === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getStrokeColor(color: number): number {
	return mixLab(color, darkSlateGray, 0.7);
}

export function getLineColor(color: number): number {
	return brighterLab(color, 1.2);
}
