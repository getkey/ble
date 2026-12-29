import React, { useMemo, type FunctionComponent } from 'react';
import type { FederatedPointerEvent } from 'pixi.js';

import { useEditorSelector } from '../hooks/useEditorStore';
import type IPoint from '../types/point';
import { cornerColor, cornerRadius } from './look';
import Point from './Point';
import Polygon from './Polygon';
import './pixiExtend';

type Props = {
	fill: number;
	points: Array<{
		point: IPoint;
		isSelected: boolean;
		id: string;
	}>;
	alpha?: number;
	onPolygonPointerDown: (ev: FederatedPointerEvent) => void;
	onVertexPointerDown: (ev: FederatedPointerEvent, vertexId: string) => void;
	isValid: boolean;
	isPaint: boolean;
	/** the handles to move them, only where they're of use: a big level has thousands */
	showCorners: boolean;
};

const ModifiablePolygon: FunctionComponent<Props> = ({
	fill,
	points,
	alpha = 1,
	onPolygonPointerDown,
	onVertexPointerDown,
	isValid,
	isPaint,
	showCorners,
}) => {
	// without handles, zooming needn't draw it again
	const scale = useEditorSelector((state) => (showCorners ? state.editor.scale : 1));
	const actualPoints = useMemo(() => points.map(({ point }) => point), [points]);

	return (
		<pixiContainer>
			<Polygon
				showInvalidTexture={!isValid}
				fill={fill}
				isPaint={isPaint}
				alpha={alpha}
				points={actualPoints}
				onPointerDown={onPolygonPointerDown}
			/>
			{showCorners && points.map(({ point, isSelected, id }) => (
				<Point
					key={id}
					fill={cornerColor}
					stroke={0xffffff}
					position={point}
					radius={cornerRadius}
					strokeWidth={1}
					scale={1 / scale}
					onPointerDown={(ev) => onVertexPointerDown(ev, id)}
					isSelected={isSelected}
				/>
			))}
		</pixiContainer>
	);
};

export default ModifiablePolygon;
