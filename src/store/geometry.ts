import { nanoid } from 'nanoid';
import { makeCCW, quickDecomp } from 'poly-decomp';
import { Box, Circle, Polygon, Vector } from 'sat';

import { addTypeToBlock, blockAliases } from '../aliases';
import { doorHeight, doorWidth, hoppiSize } from '../config';
import { AddType, AmmoType, ballAddTypes, blockAddTypes, BlockType } from '../types/entity';
import type IPoint from '../types/point';
import { boxFromPolygons, pointSegmentDistanceSquared, pointsAligned } from '../utils/geom';
import { canBeDecomposed, polygonArea, polygonIsSimple } from '../utils/level';
import { reverse } from '../utils/string';
import type {
	BallEntity,
	BlockEntity,
	EditorEntity,
	FiniteHoppiParams,
	HoppiEntity,
	InfiniteHoppiParams,
	PaintEntity,
	PolygonEntity,
	SelectionBox,
	Vertex,
} from './types';

export function isPolygonEntity(entity: EditorEntity): entity is PolygonEntity {
	return entity.kind === 'block' || entity.kind === 'paint';
}

export function isInfiniteHoppiParams(params: HoppiEntity['params']): params is InfiniteHoppiParams {
	return 'infiniteAmmo' in params;
}

export function isFiniteHoppiParams(params: HoppiEntity['params']): params is FiniteHoppiParams {
	return 'magazine' in params;
}

const BLOCK_TYPE_TO_KEY_PART: Record<BlockType, string> = {
	[BlockType.normal]: 'normal',
	[BlockType.ice]: 'ice',
	[BlockType.breakable]: 'breakable',
	[BlockType.deadly]: 'fire',
	[BlockType.bouncy]: 'bouncy',
};

export function entityLabelKey(entity: EditorEntity): string {
	switch (entity.kind) {
		case 'block':
			return `entity_${BLOCK_TYPE_TO_KEY_PART[entity.type]}_polygon`;
		case 'ball':
			return `entity_${BLOCK_TYPE_TO_KEY_PART[entity.type]}_circle`;
		case 'door':
			return 'entity_door';
		case 'hoppi':
			return 'entity_hoppi';
		case 'text':
			return 'entity_text';
		case 'paint':
			return 'entity_paint';
	}
}

export function entityDisplayName(entity: EditorEntity): string {
	switch (entity.kind) {
		case 'block':
			return `${blockAliases[entity.type]} polygon`;
		case 'ball':
			return `${blockAliases[entity.type]} circle`;
		case 'door':
			return 'Door';
		case 'hoppi':
			return 'Hoppi';
		case 'text':
			return 'Text';
		case 'paint':
			return 'Paint';
	}
}

export function isPolygonValid(vertices: ReadonlyArray<IPoint>): boolean {
	return polygonIsSimple(vertices) && canBeDecomposed(vertices);
}

export function verticesAsSatPolygons(vertices: ReadonlyArray<IPoint>): Polygon[] {
	if (vertices.length < 3) return [];
	const polygon = vertices.map(({ x, y }): [number, number] => [x, y]);
	makeCCW(polygon);
	const polygons = quickDecomp(polygon);
	return polygons.map((p) => new Polygon(
		new Vector(),
		p.map(([x, y]) => new Vector(x, y)),
	));
}

export function entityAsSat(entity: EditorEntity): { kind: 'circle'; circle: Circle } | { kind: 'polygons'; polygons: Polygon[] } {
	switch (entity.kind) {
		case 'ball':
			return {
				kind: 'circle',
				circle: new Circle(new Vector(entity.params.x, entity.params.y), entity.params.radius),
			};
		case 'block':
		case 'paint':
			return {
				kind: 'polygons',
				polygons: verticesAsSatPolygons(entity.params.vertices),
			};
		case 'door': {
			const { x, y, angle } = entity.params;
			return {
				kind: 'polygons',
				polygons: [
					new Box(new Vector(x - doorWidth / 2, y - doorHeight / 2), doorWidth, doorHeight)
						.toPolygon()
						.translate(-doorWidth / 2, -doorHeight / 2)
						.rotate(angle)
						.translate(doorWidth / 2, doorHeight / 2),
				],
			};
		}
		case 'hoppi': {
			const { x, y, angle } = entity.params;
			return {
				kind: 'polygons',
				polygons: [
					new Box(new Vector(x - hoppiSize / 2, y - hoppiSize / 2), hoppiSize, hoppiSize)
						.toPolygon()
						.translate(-hoppiSize / 2, -hoppiSize / 2)
						.rotate(angle)
						.translate(hoppiSize / 2, hoppiSize / 2),
				],
			};
		}
		case 'text': {
			const { x, y, angle, copy, fontSize } = entity.params;
			const splitted = (copy.en ?? '').split('\n');
			const rows = splitted.length;
			const cols = splitted.reduce((acc, line) => Math.max(acc, line.length), 0);
			const width = cols * fontSize;
			const height = rows * fontSize;
			return {
				kind: 'polygons',
				polygons: [
					new Box(new Vector(x - width / 2, y - height / 2), width, height)
						.toPolygon()
						.translate(-width / 2, -height / 2)
						.rotate(angle)
						.translate(width / 2, height / 2),
				],
			};
		}
	}
}

export function entityAsAabb(entity: EditorEntity): Box {
	const sat = entityAsSat(entity);
	if (sat.kind === 'circle') {
		return (sat.circle as unknown as { getAABBAsBox(): Box }).getAABBAsBox();
	}
	return boxFromPolygons(sat.polygons);
}

export function selectionAsAabb(entities: ReadonlyArray<EditorEntity>): Box {
	const { topLeft, bottomRight } = entities
		.map(entityAsAabb)
		.reduce(
			({ topLeft: tl, bottomRight: br }, box) => ({
				topLeft: {
					x: Math.min(tl.x, box.pos.x),
					y: Math.min(tl.y, box.pos.y),
				},
				bottomRight: {
					x: Math.max(br.x, box.pos.x + box.w),
					y: Math.max(br.y, box.pos.y + box.h),
				},
			}),
			{
				topLeft: { x: Infinity, y: Infinity },
				bottomRight: { x: -Infinity, y: -Infinity },
			},
		);

	return new Box(new Vector(topLeft.x, topLeft.y), bottomRight.x - topLeft.x, bottomRight.y - topLeft.y);
}

export function selectionBoxAsSat(selectionBox: SelectionBox | null): Polygon | Vector {
	if (selectionBox === null) {
		return new Vector(Infinity, Infinity);
	}
	if (selectionBox.start.x === selectionBox.end.x && selectionBox.start.y === selectionBox.end.y) {
		return new Vector(selectionBox.start.x, selectionBox.start.y);
	}
	const topLeft = {
		x: Math.min(selectionBox.start.x, selectionBox.end.x),
		y: Math.min(selectionBox.start.y, selectionBox.end.y),
	};
	const bottomRight = {
		x: Math.max(selectionBox.start.x, selectionBox.end.x),
		y: Math.max(selectionBox.start.y, selectionBox.end.y),
	};
	return new Box(
		new Vector(topLeft.x, topLeft.y),
		bottomRight.x - topLeft.x,
		bottomRight.y - topLeft.y,
	).toPolygon();
}

export function magazineToString(magazine: ReadonlyArray<AmmoType>): string {
	const mag = magazine
		.map((ammo) => {
			switch (ammo) {
				case AmmoType.grenade:
					return 'g';
				case AmmoType.bullet:
					return 'b';
				case AmmoType.empty:
					return 'e';
			}
		})
		.join('');
	return reverse(mag);
}

export function magazineFromString(str: string): AmmoType[] {
	return reverse(str).split('').map((char) => {
		switch (char) {
			case 'g':
			case 'G':
				return AmmoType.grenade;
			case 'b':
			case 'B':
				return AmmoType.bullet;
			case 'e':
			case 'E':
				return AmmoType.empty;
			default:
				throw new Error('Invalid character');
		}
	});
}

export function insertVertexAtNearestEdge(vertices: Vertex[], pos: IPoint): Vertex {
	const vertex: Vertex = { id: nanoid(), x: pos.x, y: pos.y };
	if (vertices.length === 0) {
		vertices.push(vertex);
		return vertex;
	}
	let nearestIndex = 0;
	let nearestDistance = Infinity;
	let nearestEndDistance = Infinity;
	for (let i = 0; i < vertices.length; i += 1) {
		const a = vertices[i]!;
		const b = vertices[(i + 1) % vertices.length]!;
		const distance = pointSegmentDistanceSquared(a, b, pos);
		// on a tie, prefer the segment whose second point is closest to pos
		const endDistance = (b.x - pos.x) ** 2 + (b.y - pos.y) ** 2;
		if (distance < nearestDistance || (distance === nearestDistance && endDistance < nearestEndDistance)) {
			nearestDistance = distance;
			nearestEndDistance = endDistance;
			nearestIndex = i;
		}
	}
	vertices.splice(nearestIndex + 1, 0, vertex);
	return vertex;
}

export function cleanSuperposedVerticesInPlace(vertices: Vertex[], protectedIds?: ReadonlySet<string>): void {
	for (let i = 0; vertices.length > 1 && i < vertices.length;) {
		const current = vertices[i]!;
		const nextIndex = (i + 1) % vertices.length;
		const next = vertices[nextIndex]!;
		if (current.x === next.x && current.y === next.y) {
			if (protectedIds?.has(current.id)) {
				vertices.splice(nextIndex, 1);
			} else {
				vertices.splice(i, 1);
			}
		} else {
			i += 1;
		}
	}
}

export function cleanAlignedVerticesInPlace(vertices: Vertex[]): void {
	for (let i = 0; vertices.length > 2 && i < vertices.length;) {
		const current = vertices[i]!;
		const nextIndex = (i + 1) % vertices.length;
		const laterIndex = (i + 2) % vertices.length;
		if (pointsAligned(current, vertices[nextIndex]!, vertices[laterIndex]!)) {
			vertices.splice(nextIndex, 1);
		} else {
			i += 1;
		}
	}
}

export function cleanPolygonInPlace(vertices: Vertex[], protectedIds?: ReadonlySet<string>): boolean {
	cleanSuperposedVerticesInPlace(vertices, protectedIds);
	cleanAlignedVerticesInPlace(vertices);
	return vertices.length >= 3 && polygonArea(vertices) > 0;
}

export function createDefaultEntity(addType: AddType, pos: IPoint, gridCellSize: number): EditorEntity {
	if (addType === AddType.endpoint) {
		return {
			id: nanoid(),
			kind: 'door',
			type: 'endpoint',
			params: {
				isStatic: true,
				angle: 0,
				x: pos.x,
				y: pos.y,
				rightFacing: false,
			},
		};
	}
	if (addType === AddType.player) {
		return {
			id: nanoid(),
			kind: 'hoppi',
			type: 'player',
			params: {
				isStatic: false,
				angle: 0,
				x: pos.x,
				y: pos.y,
				infiniteAmmo: AmmoType.bullet,
			},
		};
	}
	if (addType === AddType.text) {
		return {
			id: nanoid(),
			kind: 'text',
			type: 'text',
			params: {
				angle: 0,
				x: pos.x,
				y: pos.y,
				copy: { en: 'Some text\nand a new line' },
				anchor: { x: 0.5, y: 0.5 },
				align: 'left',
				fontSize: 16,
				fillColor: 0xffffff,
				opacity: 1,
			},
		};
	}
	if (addType === AddType.paint) {
		const entity: PaintEntity = {
			id: nanoid(),
			kind: 'paint',
			type: 'paint',
			params: {
				fillColor: 0xffffff,
				opacity: 1,
				vertices: [{ id: nanoid(), x: pos.x, y: pos.y }],
			},
		};
		return entity;
	}
	if (blockAddTypes.includes(addType)) {
		const entity: BlockEntity = {
			id: nanoid(),
			kind: 'block',
			type: addTypeToBlock[addType as keyof typeof addTypeToBlock],
			params: {
				isStatic: true,
				vertices: [{ id: nanoid(), x: pos.x, y: pos.y }],
			},
		};
		return entity;
	}
	if (ballAddTypes.includes(addType)) {
		const entity: BallEntity = {
			id: nanoid(),
			kind: 'ball',
			type: addTypeToBlock[addType as keyof typeof addTypeToBlock],
			params: {
				isStatic: true,
				x: pos.x,
				y: pos.y,
				radius: Math.max(1, gridCellSize / 2),
			},
		};
		return entity;
	}
	throw new Error(`Invalid addType: ${addType}`);
}
