import type IPoint from './point';
import type { AmmoType, BlockType } from './entity';

export type Align = 'left' | 'right' | 'center' | 'justify';

export type SerializedBlockEntity = {
	type: BlockType | `${BlockType}`;
	params: {
		vertices: Array<IPoint>;
		isStatic?: boolean;
	};
};

export type SerializedBallEntity = {
	type: BlockType | `${BlockType}`;
	params: {
		x: number;
		y: number;
		radius: number;
		isStatic?: boolean;
	};
};

export type SerializedDoorEntity = {
	type: 'endpoint';
	params: {
		x: number;
		y: number;
		angle?: number;
		isStatic?: boolean;
		rightFacing?: boolean;
		destination?: string;
	};
};

export type SerializedTextEntity = {
	type: 'text';
	params: {
		x: number;
		y: number;
		angle?: number;
		anchor: {
			x: number;
			y: number;
		};
		copy: {
			en: string;
			[index: string]: string;
		};
		align?: Align;
		fontSize?: number;
		fillColor?: number;
		opacity?: number;
	};
};

export type SerializedHoppiEntity = {
	type: 'player';
	params: ({
		x: number;
		y: number;
		angle?: number;
		isStatic?: boolean;
		infiniteAmmo: AmmoType | `${AmmoType}`;
	} | {
		x: number;
		y: number;
		angle?: number;
		isStatic?: boolean;
		magazine: Array<AmmoType | `${AmmoType}`>;
	});
};

export type SerializedPaintEntity = {
	type: 'paint';
	params: {
		fillColor: number;
		opacity?: number;
		vertices: Array<IPoint>;
	};
};

export type SerializedEntity =
	| SerializedBlockEntity
	| SerializedBallEntity
	| SerializedDoorEntity
	| SerializedHoppiEntity
	| SerializedTextEntity
	| SerializedPaintEntity;

export type SerializedLevel = {
	formatVersion: number;
	name: string;
	timings: [number, number];
	entities: Array<SerializedEntity>;
};
