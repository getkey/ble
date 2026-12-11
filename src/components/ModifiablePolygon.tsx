import React, { Fragment, useMemo, type FunctionComponent } from 'react';
import { Rectangle, type FederatedPointerEvent } from 'pixi.js';

import { useEditorSelector } from '../hooks/useEditorStore';
import type IPoint from '../types/point';
import Point from './Point';
import Polygon from './Polygon';
import ProgressiveText from './ProgressiveText';
import './pixiExtend';

const emptyArea = new Rectangle(0, 0, 0, 0);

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
};

const ModifiablePolygon: FunctionComponent<Props> = ({
	fill,
	points,
	alpha = 1,
	onPolygonPointerDown,
	onVertexPointerDown,
	isValid,
}) => {
	const scale = useEditorSelector((state) => state.editor.scale);
	const actualPoints = useMemo(() => points.map(({ point }) => point), [points]);

	return (
		<pixiContainer>
			<Polygon
				showInvalidTexture={!isValid}
				fill={fill}
				alpha={alpha}
				points={actualPoints}
				onPointerDown={onPolygonPointerDown}
			/>
			{points.map(({ point, isSelected, id }, i) => (
				<Fragment key={id}>
					<Point
						fill={0x0000ff}
						stroke={0xffffff}
						position={point}
						radius={7}
						strokeWidth={1}
						scale={1 / scale}
						onPointerDown={(ev) => onVertexPointerDown(ev, id)}
						isSelected={isSelected}
					/>
					<ProgressiveText
						text={i + 1}
						position={point}
						fillColor={0xffffff}
						anchor={{ x: 0.5, y: 0.5 }}
						scale={0.5 / scale}
						interactive={false}
						hitArea={emptyArea}
					/>
				</Fragment>
			))}
		</pixiContainer>
	);
};

export default ModifiablePolygon;
