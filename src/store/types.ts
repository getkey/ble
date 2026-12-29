import type { AmmoType, BlockType } from '../types/entity';
import type IPoint from '../types/point';
import type { Align } from '../types/snapshot';

export const doorDestinationRegex = /(?:(?:https:\/\/)?bombhopper\.io\/(?:levels\/|\?level=))?([0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12})/;

export type Vertex = {
	id: string;
	x: number;
	y: number;
};

export type BlockEntity = {
	id: string;
	kind: 'block';
	type: BlockType;
	params: {
		isStatic: boolean;
		vertices: Vertex[];
	};
};

export type BallEntity = {
	id: string;
	kind: 'ball';
	type: BlockType;
	params: {
		isStatic: boolean;
		x: number;
		y: number;
		radius: number;
	};
};

export type DoorEntity = {
	id: string;
	kind: 'door';
	type: 'endpoint';
	params: {
		isStatic: boolean;
		angle: number;
		x: number;
		y: number;
		rightFacing: boolean;
		destination?: string;
	};
};

export type InfiniteHoppiParams = {
	isStatic: boolean;
	angle: number;
	x: number;
	y: number;
	infiniteAmmo: AmmoType;
};

export type FiniteHoppiParams = {
	isStatic: boolean;
	angle: number;
	x: number;
	y: number;
	magazine: AmmoType[];
};

export type HoppiEntity = {
	id: string;
	kind: 'hoppi';
	type: 'player';
	params: InfiniteHoppiParams | FiniteHoppiParams;
};

export type TextEntity = {
	id: string;
	kind: 'text';
	type: 'text';
	params: {
		angle: number;
		x: number;
		y: number;
		copy: Record<string, string>;
		anchor: IPoint;
		align: Align;
		fontSize: number;
		fillColor: number;
		opacity: number;
	};
};

export type PaintEntity = {
	id: string;
	kind: 'paint';
	type: 'paint';
	params: {
		fillColor: number;
		opacity: number;
		vertices: Vertex[];
	};
};

export type EditorEntity =
	| BlockEntity
	| BallEntity
	| DoorEntity
	| HoppiEntity
	| TextEntity
	| PaintEntity;

export type PolygonEntity = BlockEntity | PaintEntity;

export type LevelState = {
	name: string;
	timings: [number, number];
	entities: EditorEntity[];
};

export type SelectionBox = {
	start: IPoint;
	end: IPoint;
};

export type RenderZone = {
	x: number;
	y: number;
	width: number;
	height: number;
};
