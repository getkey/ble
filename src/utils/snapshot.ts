import { nanoid } from 'nanoid';

import { DEFAULT_LEVEL_NAME } from '../config';
import { AmmoType, BlockType } from '../types/entity';
import type { Align, SerializedEntity, SerializedLevel } from '../types/snapshot';
import { clampTiming, validateLevel, withClampedTimings } from './level';
import { cleanPolygonInPlace, isFiniteHoppiParams, isPolygonValid, trimMagazine } from '../store/geometry';
import type { EditorEntity, LevelState, Vertex } from '../store/types';


function makeVertices(raw: ReadonlyArray<{ x: number; y: number }>): Vertex[] {
	return raw.map(({ x, y }) => ({ id: nanoid(), x, y }));
}

function stripVertexIds(vertices: ReadonlyArray<Vertex>): Array<{ x: number; y: number }> {
	return vertices.map(({ x, y }) => ({ x, y }));
}

export function deserializeEntity(raw: Record<string, unknown>): EditorEntity {
	const type = raw.type as string;
	const params = (raw.params ?? {}) as Record<string, unknown>;

	if (type === 'endpoint') {
		return {
			id: nanoid(),
			kind: 'door',
			type: 'endpoint',
			params: {
				isStatic: typeof params.isStatic === 'boolean' ? params.isStatic : true,
				angle: typeof params.angle === 'number' ? params.angle : 0,
				x: Number(params.x ?? 0),
				y: Number(params.y ?? 0),
				rightFacing: typeof params.rightFacing === 'boolean' ? params.rightFacing : false,
				...(typeof params.destination === 'string' ? { destination: params.destination } : {}),
			},
		};
	}

	if (type === 'player') {
		const base = {
			isStatic: typeof params.isStatic === 'boolean' ? params.isStatic : false,
			angle: typeof params.angle === 'number' ? params.angle : 0,
			x: Number(params.x ?? 0),
			y: Number(params.y ?? 0),
		};
		if (Object.prototype.hasOwnProperty.call(params, 'infiniteAmmo')) {
			return {
				id: nanoid(),
				kind: 'hoppi',
				type: 'player',
				params: {
					...base,
					infiniteAmmo: params.infiniteAmmo as AmmoType,
				},
			};
		}
		return {
			id: nanoid(),
			kind: 'hoppi',
			type: 'player',
			params: {
				...base,
				magazine: Array.isArray(params.magazine) ? (params.magazine as AmmoType[]) : [AmmoType.bullet],
			},
		};
	}

	if (type === 'text') {
		const rawCopy = (params.copy ?? { en: '' }) as Record<string, string | undefined>;
		const copy: Record<string, string> = { en: typeof rawCopy.en === 'string' ? rawCopy.en : '' };
		for (const [code, text] of Object.entries(rawCopy)) {
			if (code !== 'en' && typeof text === 'string') {
				copy[code] = text;
			}
		}
		const anchor = (params.anchor ?? { x: 0.5, y: 0.5 }) as { x: number; y: number };
		return {
			id: nanoid(),
			kind: 'text',
			type: 'text',
			params: {
				angle: typeof params.angle === 'number' ? params.angle : 0,
				x: Number(params.x ?? 0),
				y: Number(params.y ?? 0),
				copy,
				anchor: { x: Number(anchor.x ?? 0.5), y: Number(anchor.y ?? 0.5) },
				align: (typeof params.align === 'string' ? params.align : 'left') as Align,
				fontSize: typeof params.fontSize === 'number' ? params.fontSize : 16,
				fillColor: typeof params.fillColor === 'number' ? params.fillColor : 0xffffff,
				opacity: typeof params.opacity === 'number' ? params.opacity : 1,
			},
		};
	}

	if (type === 'paint') {
		return {
			id: nanoid(),
			kind: 'paint',
			type: 'paint',
			params: {
				fillColor: typeof params.fillColor === 'number' ? params.fillColor : 0xffffff,
				opacity: typeof params.opacity === 'number' ? params.opacity : 1,
				vertices: makeVertices((params.vertices ?? []) as Array<{ x: number; y: number }>),
			},
		};
	}

	if (Array.isArray(params.vertices)) {
		return {
			id: nanoid(),
			kind: 'block',
			type: type as BlockType,
			params: {
				isStatic: typeof params.isStatic === 'boolean' ? params.isStatic : true,
				vertices: makeVertices(params.vertices as Array<{ x: number; y: number }>),
			},
		};
	}

	return {
		id: nanoid(),
		kind: 'ball',
		type: type as BlockType,
		params: {
			isStatic: typeof params.isStatic === 'boolean' ? params.isStatic : true,
			x: Number(params.x ?? 0),
			y: Number(params.y ?? 0),
			radius: Number(params.radius ?? 30),
		},
	};
}

export function serializeEntity(entity: EditorEntity): SerializedEntity {
	switch (entity.kind) {
		case 'block':
			return {
				type: entity.type,
				params: {
					isStatic: entity.params.isStatic,
					vertices: stripVertexIds(entity.params.vertices),
				},
			};
		case 'ball':
			return {
				type: entity.type,
				params: {
					isStatic: entity.params.isStatic,
					x: entity.params.x,
					y: entity.params.y,
					radius: entity.params.radius,
				},
			};
		case 'door': {
			const params: {
				isStatic: boolean;
				angle: number;
				x: number;
				y: number;
				rightFacing: boolean;
				destination?: string;
			} = {
				isStatic: entity.params.isStatic,
				angle: entity.params.angle,
				x: entity.params.x,
				y: entity.params.y,
				rightFacing: entity.params.rightFacing,
			};
			if (entity.params.destination !== undefined) {
				params.destination = entity.params.destination;
			}
			return { type: 'endpoint', params };
		}
		case 'hoppi':
			if (isFiniteHoppiParams(entity.params)) {
				return {
					type: 'player',
					params: {
						isStatic: entity.params.isStatic,
						angle: entity.params.angle,
						x: entity.params.x,
						y: entity.params.y,
						magazine: [...entity.params.magazine],
					},
				};
			}
			return {
				type: 'player',
				params: {
					isStatic: entity.params.isStatic,
					angle: entity.params.angle,
					x: entity.params.x,
					y: entity.params.y,
					infiniteAmmo: entity.params.infiniteAmmo,
				},
			};
		case 'text': {
			const copy: { en: string; [index: string]: string } = { en: entity.params.copy.en ?? '' };
			for (const [code, text] of Object.entries(entity.params.copy)) {
				if (code === 'en' || text === '') continue;
				copy[code] = text;
			}
			return {
				type: 'text',
				params: {
					angle: entity.params.angle,
					x: entity.params.x,
					y: entity.params.y,
					copy,
					anchor: { x: entity.params.anchor.x, y: entity.params.anchor.y },
					align: entity.params.align,
					fontSize: entity.params.fontSize,
					fillColor: entity.params.fillColor,
					opacity: entity.params.opacity,
				},
			};
		}
		case 'paint':
			return {
				type: 'paint',
				params: {
					fillColor: entity.params.fillColor,
					opacity: entity.params.opacity,
					vertices: stripVertexIds(entity.params.vertices),
				},
			};
	}
}

export function deserializeLevel(snapshot: Record<string, unknown>): LevelState {
	const rawEntities = Array.isArray(snapshot.entities) ? (snapshot.entities as Array<Record<string, unknown>>) : [];
	const rawTimings = Array.isArray(snapshot.timings) ? (snapshot.timings as number[]) : [0, 0];
	return {
		name: typeof snapshot.name === 'string' ? snapshot.name : DEFAULT_LEVEL_NAME,
		timings: [clampTiming(rawTimings[0] ?? 0), clampTiming(rawTimings[1] ?? 0)],
		entities: rawEntities.map(deserializeEntity),
	};
}

export function serializeLevel(level: LevelState): SerializedLevel {
	return {
		formatVersion: 0,
		name: level.name,
		timings: [level.timings[0], level.timings[1]],
		entities: level.entities.map(serializeEntity),
	};
}

/**
 * The level as it may leave the editor (file, localStorage, host): polygons are cleaned the way deselecting cleans
 * them (redundant vertices, from imported levels), texts with no copy are left out, as are the empty slots after
 * Hoppi's last shot, and an empty name becomes the default one. The level never holds an invalid polygon (the drawing in progress is kept outside it); one would be
 * left out rather than make the whole level invalid.
 * Doesn't modify `level`.
 */
export function exportableLevel(level: LevelState): SerializedLevel {
	const entities: EditorEntity[] = [];
	for (const entity of level.entities) {
		if (entity.kind === 'block' || entity.kind === 'paint') {
			const vertices = entity.params.vertices.map((v) => ({ ...v }));
			if (!cleanPolygonInPlace(vertices) || !isPolygonValid(vertices)) continue;
			entities.push({ ...entity, params: { ...entity.params, vertices } } as EditorEntity);
		} else if (entity.kind === 'text') {
			if (Object.values(entity.params.copy).some((text) => text !== '')) entities.push(entity);
		} else if (entity.kind === 'hoppi' && isFiniteHoppiParams(entity.params)) {
			entities.push({ ...entity, params: { ...entity.params, magazine: trimMagazine(entity.params.magazine) } });
		} else {
			entities.push(entity);
		}
	}
	// the name field can be emptied while typing; the validator requires one
	return serializeLevel({ ...level, name: level.name === '' ? DEFAULT_LEVEL_NAME : level.name, entities });
}

/** Raw entities with their magazines trimmed: they could end with empty slots before the validator refused it */
export function withTrimmedMagazines(entities: unknown): unknown {
	if (!Array.isArray(entities)) return entities;
	return entities.map((entity: { params?: { magazine?: unknown } } | null) => {
		const magazine = entity?.params?.magazine;
		if (!Array.isArray(magazine)) return entity;
		return { ...entity, params: { ...entity?.params, magazine: trimMagazine(magazine) } };
	});
}

/**
 * A level from outside the editor (file, localStorage, host): what older editors allowed (long timings, empty last
 * slots) put right, validated, then made editable.
 * Throws an InvalidLevelError listing every problem if it's invalid.
 */
export function parseLevel(raw: unknown): LevelState {
	let level = withClampedTimings(raw);
	if (typeof level === 'object' && level !== null && 'entities' in level) {
		level = { ...level, entities: withTrimmedMagazines(level.entities) };
	}
	validateLevel(level);
	return deserializeLevel(level as Record<string, unknown>);
}

/** exportableLevel, validated: throws an InvalidLevelError if something in it is still invalid */
export function exportValidLevel(level: LevelState): SerializedLevel {
	const snapshot = exportableLevel(level);
	validateLevel(snapshot);
	return snapshot;
}
