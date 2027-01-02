import React, { useEffect, useRef, type FunctionComponent } from 'react';
import styled from '@emotion/styled';

import { useDraftLibrary } from '../hooks/useDrafts';
import type { LevelDraft } from '../drafts/storage';
import { doorColor, doorHeight, doorWidth, hoppiColor, hoppiSize } from '../config';
import type IPoint from '../types/point';
import type { SerializedEntity, SerializedLevel } from '../types/snapshot';
import { getLineColor, getStrokeColor, hexToString } from '../utils/color';
import { materialColors } from './look';
import { theme } from './ui';

const WIDTH = 96;
const HEIGHT = 60;
const MARGIN = 4;

const Picture = styled.canvas`
	flex: none;
	width: ${WIDTH}px;
	height: ${HEIGHT}px;
	border-radius: 4px;
	background: ${theme.field};
`;

type Shape = { points: IPoint[]; radius?: number; fill: string; line?: string; opacity?: number };

function rectangle({ x, y, angle = 0 }: { x: number; y: number; angle?: number }, width: number, height: number): IPoint[] {
	const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
	return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
		const [dx, dy] = [(sx! * width) / 2, (sy! * height) / 2];
		return { x: x + dx * cos - dy * sin, y: y + dx * sin + dy * cos };
	});
}

/** Texts are left out: too small to read */
function shapeOf({ type, params }: SerializedEntity): Shape | null {
	const coloured = (color: number) => ({ fill: hexToString(getStrokeColor(color)), line: hexToString(getLineColor(color)) });
	if (type === 'text') return null;
	if (type === 'endpoint') return { points: rectangle(params, doorWidth, doorHeight), ...coloured(doorColor) };
	if (type === 'player') return { points: rectangle(params, hoppiSize, hoppiSize), ...coloured(hoppiColor) };
	if (type === 'paint') return { points: params.vertices, fill: hexToString(params.fillColor), opacity: params.opacity };
	const look = coloured(materialColors[type]);
	return 'vertices' in params
		? { points: params.vertices, ...look }
		: { points: [params], radius: params.radius, ...look };
}

function draw(canvas: HTMLCanvasElement, level: SerializedLevel): void {
	const g = canvas.getContext('2d');
	if (!g) return;
	const shapes = level.entities.map(shapeOf).filter((shape) => shape !== null);
	let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
	for (const { points, radius = 0 } of shapes) {
		for (const { x, y } of points) {
			left = Math.min(left, x - radius);
			top = Math.min(top, y - radius);
			right = Math.max(right, x + radius);
			bottom = Math.max(bottom, y + radius);
		}
	}
	const density = window.devicePixelRatio || 1;
	// setting the size also clears it
	canvas.width = WIDTH * density;
	canvas.height = HEIGHT * density;
	if (shapes.length === 0) return;
	const scale = Math.min((WIDTH - 2 * MARGIN) / Math.max(right - left, 1), (HEIGHT - 2 * MARGIN) / Math.max(bottom - top, 1), 0.5);
	g.scale(density, density);
	g.translate(WIDTH / 2, HEIGHT / 2);
	g.scale(scale, scale);
	g.translate(-(left + right) / 2, -(top + bottom) / 2);
	g.lineWidth = 1 / scale;
	for (const { points, radius, fill, line, opacity = 1 } of shapes) {
		g.beginPath();
		if (radius !== undefined) g.arc(points[0]!.x, points[0]!.y, radius, 0, 2 * Math.PI);
		else for (const { x, y } of points) g.lineTo(x, y);
		g.closePath();
		g.globalAlpha = opacity;
		g.fillStyle = fill;
		g.fill();
		if (line) {
			g.strokeStyle = line;
			g.stroke();
		}
	}
}

/** What a draft's level looks like, as it was last saved */
const LevelPicture: FunctionComponent<{ draft: LevelDraft }> = ({ draft: { id, updatedAt } }) => {
	const library = useDraftLibrary();
	const ref = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		let active = true;
		library.levelOf(id).then((level) => {
			if (active && ref.current && level) draw(ref.current, level as SerializedLevel);
		}).catch((err: unknown) => console.warn('No picture for a draft', err));
		return () => {
			active = false;
		};
	}, [library, id, updatedAt]);
	return <Picture ref={ref} aria-hidden />;
};

export default LevelPicture;
