import {
	createNextState,
	createSlice,
	current,
	isDraft,
	type Action,
	type Draft,
	type PayloadAction,
} from '@reduxjs/toolkit';
import { createHistoryAdapter, type HistoryState } from 'history-adapter/redux';

import { DEFAULT_LEVEL_NAME } from '../config';
import { AmmoType } from '../types/entity';
import type IPoint from '../types/point';
import type { Align } from '../types/snapshot';
import type { Material } from '../types/tool';
import { clampTiming } from '../utils/level';
import {
	cleanPolygonInPlace,
	isPolygonValid,
	isPolygonValidAfterMerge,
	mergeRedundantVerticesInPlace,
	isFiniteHoppiParams,
	isPolygonEntity,
	trimMagazine,
	type HoppiAmmo,
	translateEntityInPlace,
} from './geometry';
import { doorDestinationRegex, type EditorEntity, type LevelState, type PolygonEntity, type Vertex } from './types';

export const levelHistory = createHistoryAdapter<LevelState>({ limit: 100 });

export type LevelSliceState = HistoryState<LevelState> & {
	inGroup: boolean;
};

const emptyLevel: LevelState = {
	name: DEFAULT_LEVEL_NAME,
	timings: [0, 0],
	entities: [],
};

export function createInitialLevelSliceState(level: LevelState = emptyLevel): LevelSliceState {
	return {
		...levelHistory.getInitialState(level),
		inGroup: false,
	};
}

const applyNextLevel = levelHistory.undoableReducer<PayloadAction<LevelState>, LevelSliceState>(
	(_draft, action) => action.payload,
	{ selectHistoryState: (state) => state },
);

/**
 * Wraps an Immer level recipe with history-adapter tracking and SoftUndoManager-style grouping:
 * - No-op actions (where Immer produces the exact same `LevelState` reference) record zero undo
 *   entries and leave redo history intact (e.g. cleaning already-valid entities on deselect).
 * - Outside a group, every real mutation records one undo step.
 * - Inside a group (startUndoGroup..stopUndoGroup), the first real mutation records the pre-group
 *   snapshot and pauses history until stopUndoGroup, so multi-frame drags and typing collapse into
 *   one undo step and no-op focus/blur cycles record zero entries.
 */
function groupedUndoable<A extends Action>(
	recipe: (draft: Draft<LevelState>, action: A) => void,
) {
	return (state: Draft<LevelSliceState>, action: A) => {
		const before: LevelState = isDraft(state.present) ? current(state.present) : state.present;
		const next = createNextState(before, (draft) => {
			recipe(draft, action);
		});
		if (next === before) return;

		applyNextLevel(state, { type: action.type, payload: next });
		if (state.inGroup && !state.paused) {
			levelHistory.pause(state);
		}
	};
}

function groupedUndoableVoid(recipe: (draft: Draft<LevelState>) => void) {
	const wrapped = groupedUndoable<Action>((draft) => recipe(draft));
	return (state: Draft<LevelSliceState>) => {
		wrapped(state, { type: '' });
	};
}

function findEntity(level: Draft<LevelState>, id: string): Draft<EditorEntity> | undefined {
	return level.entities.find((entity) => entity.id === id);
}

/** On deselection: polygons lose redundant vertices (imported levels), texts with no copy at all are removed */
function cleanEntityInPlace(level: Draft<LevelState>, entityId: string): void {
	const index = level.entities.findIndex((entity) => entity.id === entityId);
	if (index === -1) return;
	const entity = level.entities[index]!;
	if (isPolygonEntity(entity)) {
		const valid = cleanPolygonInPlace(entity.params.vertices);
		if (!valid) {
			level.entities.splice(index, 1);
		}
	} else if (entity.kind === 'text') {
		const hasText = Object.values(entity.params.copy).some((text) => text !== '');
		if (!hasText) {
			level.entities.splice(index, 1);
		}
	} else if (entity.kind === 'hoppi' && isFiniteHoppiParams(entity.params) && entity.params.magazine[0] === AmmoType.empty) {
		entity.params.magazine = trimMagazine(entity.params.magazine);
	}
}

export const levelSlice = createSlice({
	name: 'level',
	initialState: createInitialLevelSliceState(),
	reducers: {
		startUndoGroup(state) {
			// auto-close any open group (blur can fire after pointerdown)
			state.inGroup = true;
			levelHistory.resume(state);
		},
		stopUndoGroup(state) {
			state.inGroup = false;
			levelHistory.resume(state);
		},
		undo(state) {
			state.inGroup = false;
			levelHistory.resume(state);
			levelHistory.undo(state);
		},
		redo(state) {
			state.inGroup = false;
			levelHistory.resume(state);
			levelHistory.redo(state);
		},
		/** Replaces the level and resets undo history (used when loading a level from a URL/host) */
		loadLevel(state, action: PayloadAction<LevelState>) {
			state.inGroup = false;
			levelHistory.resume(state);
			state.present = action.payload;
			levelHistory.clearHistory(state);
		},
		/** Replaces the level as an undoable action (used when importing a JSON file) */
		replaceLevel: groupedUndoable((level, action: PayloadAction<LevelState>) => {
			level.name = action.payload.name;
			level.timings = action.payload.timings;
			level.entities = action.payload.entities;
		}),
		clearLevel: groupedUndoableVoid((level) => {
			if (level.entities.length === 0 && level.name === DEFAULT_LEVEL_NAME && level.timings[0] === 0 && level.timings[1] === 0) {
				return;
			}
			level.entities = [];
			level.name = DEFAULT_LEVEL_NAME;
			level.timings = [0, 0];
		}),
		setLevelName: groupedUndoable((level, action: PayloadAction<string>) => {
			level.name = action.payload;
		}),
		// each sets its own time only: typing "15" over "20" must not drag the other star to 1 s on the "1";
		// orderStarTimings puts them back in order when the field is left
		set2StarsTime: groupedUndoable((level, action: PayloadAction<number>) => {
			level.timings[0] = clampTiming(action.payload);
		}),
		set3StarsTime: groupedUndoable((level, action: PayloadAction<number>) => {
			level.timings[1] = clampTiming(action.payload);
		}),
		/** 2 stars must take at least as long as 3 stars: the other time follows the one just edited */
		orderStarTimings: groupedUndoable((level, action: PayloadAction<'2stars' | '3stars'>) => {
			const [two, three] = level.timings;
			if (two >= three) return;
			if (action.payload === '2stars') level.timings[1] = two;
			else level.timings[0] = three;
		}),
		/** Adds entities; invalid polygons are left out (the level never holds one). */
		addEntities: groupedUndoable((level, action: PayloadAction<EditorEntity[]>) => {
			level.entities.push(...action.payload.filter((entity) => !isPolygonEntity(entity) || isPolygonValid(entity.params.vertices)));
		}),
		removeEntities: groupedUndoable((level, action: PayloadAction<string[]>) => {
			const ids = new Set(action.payload);
			if (!level.entities.some((entity) => ids.has(entity.id))) return;
			level.entities = level.entities.filter((entity) => !ids.has(entity.id));
		}),
		moveEntities: groupedUndoable((level, action: PayloadAction<{ ids: string[]; dx: number; dy: number }>) => {
			const { ids, dx, dy } = action.payload;
			if (dx === 0 && dy === 0) return;
			const idSet = new Set(ids);
			for (const entity of level.entities) {
				if (idSet.has(entity.id)) translateEntityInPlace(entity, dx, dy);
			}
		}),
		reorderEntity: groupedUndoable((level, action: PayloadAction<{ id: string; position: number }>) => {
			const { id, position } = action.payload;
			const currentIndex = level.entities.findIndex((entity) => entity.id === id);
			if (currentIndex === -1) return;
			const [entity] = level.entities.splice(currentIndex, 1);
			const clamped = Math.max(0, Math.min(position, level.entities.length));
			level.entities.splice(clamped, 0, entity!);
		}),
		setEntityAngle: groupedUndoable((level, action: PayloadAction<{ id: string; angle: number }>) => {
			const entity = findEntity(level, action.payload.id);
			if (!entity || !('angle' in entity.params)) return;
			entity.params.angle = action.payload.angle;
		}),
		/** All the way to the front or back, keeping their own order */
		reorderEntities: groupedUndoable((level, action: PayloadAction<{ ids: string[]; to: 'front' | 'back' }>) => {
			const { ids, to } = action.payload;
			const idSet = new Set(ids);
			const moved = level.entities.filter((entity) => idSet.has(entity.id));
			const others = level.entities.filter((entity) => !idSet.has(entity.id));
			const next = to === 'front' ? [...others, ...moved] : [...moved, ...others];
			// already there: no undo step
			if (next.every((entity, i) => entity.id === level.entities[i]!.id)) return;
			level.entities = next;
		}),
		setEntitiesStatic: groupedUndoable((level, action: PayloadAction<{ ids: string[]; isStatic: boolean }>) => {
			const idSet = new Set(action.payload.ids);
			for (const entity of level.entities) {
				if (idSet.has(entity.id) && 'isStatic' in entity.params) entity.params.isStatic = action.payload.isStatic;
			}
		}),
		/** Shapes only; circles can't be paint, so they keep their material then */
		setEntitiesMaterial: groupedUndoable((level, action: PayloadAction<{ ids: string[]; material: Material }>) => {
			const { ids, material } = action.payload;
			const idSet = new Set(ids);
			level.entities.forEach((entity, i) => {
				if (!idSet.has(entity.id)) return;
				if (entity.kind === 'block' && material === 'paint') {
					const { vertices } = entity.params;
					level.entities[i] = { id: entity.id, kind: 'paint', type: 'paint', params: { fillColor: 0xffffff, opacity: 1, vertices } };
				} else if (entity.kind === 'paint' && material !== 'paint') {
					const { vertices } = entity.params;
					level.entities[i] = { id: entity.id, kind: 'block', type: material, params: { isStatic: true, vertices } };
				} else if ((entity.kind === 'block' || entity.kind === 'ball') && material !== 'paint') {
					entity.type = material;
				}
			});
		}),
		setEntityRadius: groupedUndoable((level, action: PayloadAction<{ id: string; radius: number }>) => {
			const entity = findEntity(level, action.payload.id);
			if (!entity || entity.kind !== 'ball') return;
			// the validator requires a radius > 0
			if (!Number.isFinite(action.payload.radius) || action.payload.radius <= 0) return;
			entity.params.radius = action.payload.radius;
		}),
		setEntityFillColor: groupedUndoable((level, action: PayloadAction<{ id: string; fillColor: number }>) => {
			const entity = findEntity(level, action.payload.id);
			if (!entity || !('fillColor' in entity.params)) return;
			entity.params.fillColor = action.payload.fillColor;
		}),
		setEntityOpacity: groupedUndoable((level, action: PayloadAction<{ id: string; opacity: number }>) => {
			const entity = findEntity(level, action.payload.id);
			if (!entity || !('opacity' in entity.params)) return;
			entity.params.opacity = action.payload.opacity;
		}),
		setDoorRightFacing: groupedUndoable((level, action: PayloadAction<{ id: string; rightFacing: boolean }>) => {
			const entity = findEntity(level, action.payload.id);
			if (!entity || entity.kind !== 'door') return;
			entity.params.rightFacing = action.payload.rightFacing;
		}),
		setDoorDestination: groupedUndoable((level, action: PayloadAction<{ id: string; destination?: string }>) => {
			const entity = findEntity(level, action.payload.id);
			if (!entity || entity.kind !== 'door') return;
			const { destination } = action.payload;
			if (destination === undefined) {
				delete entity.params.destination;
				return;
			}
			const matches = doorDestinationRegex.exec(destination);
			if (matches === null || matches.length < 2) return;
			entity.params.destination = matches[1];
		}),
		/** `ammo.magazine` is in firing order (first shot first); the level stores it the other way round */
		setHoppiAmmo: groupedUndoable((level, action: PayloadAction<{ id: string; ammo: HoppiAmmo }>) => {
			const entity = findEntity(level, action.payload.id);
			if (!entity || entity.kind !== 'hoppi') return;
			const { isStatic, angle, x, y } = entity.params;
			const { ammo } = action.payload;
			if ('infinite' in ammo) {
				if (ammo.infinite === AmmoType.empty) return;
				entity.params = { isStatic, angle, x, y, infiniteAmmo: ammo.infinite };
			} else {
				entity.params = { isStatic, angle, x, y, magazine: [...ammo.magazine].reverse() };
			}
		}),
		setTextCopy: groupedUndoable((level, action: PayloadAction<{ id: string; lang: string; text: string }>) => {
			const entity = findEntity(level, action.payload.id);
			if (!entity || entity.kind !== 'text') return;
			entity.params.copy[action.payload.lang] = action.payload.text;
		}),
		removeTextLang: groupedUndoable((level, action: PayloadAction<{ id: string; lang: string }>) => {
			const entity = findEntity(level, action.payload.id);
			if (!entity || entity.kind !== 'text' || action.payload.lang === 'en') return;
			delete entity.params.copy[action.payload.lang];
		}),
		setTextAlign: groupedUndoable((level, action: PayloadAction<{ id: string; align: Align }>) => {
			const entity = findEntity(level, action.payload.id);
			if (!entity || entity.kind !== 'text') return;
			entity.params.align = action.payload.align;
		}),
		setTextFontSize: groupedUndoable((level, action: PayloadAction<{ id: string; fontSize: number }>) => {
			const entity = findEntity(level, action.payload.id);
			if (!entity || entity.kind !== 'text') return;
			if (action.payload.fontSize < 1 || !Number.isInteger(action.payload.fontSize)) return;
			entity.params.fontSize = action.payload.fontSize;
		}),
		/**
		 * Commits a drawn polygon in one step: replaces the vertices of `entityId`, or adds `entity` (a new polygon,
		 * its own vertices ignored). Refused (no-op) unless the vertices form a valid polygon.
		 */
		commitPolygon: groupedUndoable((level, action: PayloadAction<{ entityId: string; vertices: Vertex[]; entity?: PolygonEntity }>) => {
			const { entityId, vertices, entity: newEntity } = action.payload;
			if (!isPolygonValid(vertices)) return;
			const existing = findEntity(level, entityId);
			if (existing) {
				if (!isPolygonEntity(existing)) return;
				existing.params.vertices = vertices.map((v) => ({ ...v }));
			} else if (newEntity && newEntity.id === entityId) {
				level.entities.push({ ...newEntity, params: { ...newEntity.params, vertices: vertices.map((v) => ({ ...v })) } } as EditorEntity);
			}
		}),
		/**
		 * Moves `primaryId` to `primaryPos` and the other vertices by the same offset. The whole move is skipped if
		 * a polygon would become invalid; landing exactly on a neighbour, or lining points up, counts as merging
		 * the redundant vertex (the drag's mergeRedundantVertices removes it on release).
		 */
		/** Adds a corner to a polygon, after its corner `afterId` */
		insertVertex: groupedUndoable((level, action: PayloadAction<{ entityId: string; afterId: string; vertex: Vertex }>) => {
			const { entityId, afterId, vertex } = action.payload;
			const entity = findEntity(level, entityId);
			if (!entity || !isPolygonEntity(entity)) return;
			const index = entity.params.vertices.findIndex((v) => v.id === afterId);
			if (index !== -1) entity.params.vertices.splice(index + 1, 0, vertex);
		}),
		moveVertices: groupedUndoable((level, action: PayloadAction<{
			primaryId: string;
			primaryPos: IPoint;
			otherIds: string[];
		}>) => {
			const { primaryId, primaryPos, otherIds } = action.payload;
			let primary: IPoint | undefined;
			for (const entity of level.entities) {
				if (!isPolygonEntity(entity)) continue;
				primary = entity.params.vertices.find((v) => v.id === primaryId);
				if (primary) break;
			}
			if (!primary) return;
			const dx = primaryPos.x - primary.x;
			const dy = primaryPos.y - primary.y;
			if (dx === 0 && dy === 0) return;
			const moved = new Set(otherIds);
			moved.add(primaryId);

			const updates: Array<{ entity: Draft<PolygonEntity>; vertices: Vertex[] }> = [];
			for (const entity of level.entities) {
				if (!isPolygonEntity(entity)) continue;
				const { vertices } = entity.params;
				if (!vertices.some((v) => moved.has(v.id))) continue;
				const candidate = vertices.map((v) => (moved.has(v.id) ? { id: v.id, x: v.x + dx, y: v.y + dy } : { ...v }));
				if (!isPolygonValidAfterMerge(candidate, moved)) return;
				updates.push({ entity, vertices: candidate });
			}
			for (const { entity, vertices } of updates) {
				entity.params.vertices = vertices;
			}
		}),
		/**
		 * Removes vertices; a polygon losing all of them is removed. Refused (no-op) as a whole if a polygon
		 * would be left invalid or with fewer than 3 vertices.
		 */
		removeVertices: groupedUndoable((level, action: PayloadAction<string[]>) => {
			const ids = new Set(action.payload);
			const updates: Array<{ entity: Draft<PolygonEntity>; vertices: Vertex[] }> = [];
			const removed = new Set<string>();
			for (const entity of level.entities) {
				if (!isPolygonEntity(entity)) continue;
				const { vertices } = entity.params;
				const remaining = vertices.filter((v) => !ids.has(v.id)).map((v) => ({ ...v }));
				if (remaining.length === vertices.length) continue;
				if (remaining.length === 0) {
					removed.add(entity.id);
				} else if (isPolygonValid(remaining)) {
					updates.push({ entity, vertices: remaining });
				} else {
					return;
				}
			}
			for (const { entity, vertices } of updates) {
				entity.params.vertices = vertices;
			}
			if (removed.size > 0) {
				level.entities = level.entities.filter((entity) => !removed.has(entity.id));
			}
		}),
		/** Merges the redundant vertices of the given polygons (see mergeRedundantVerticesInPlace), keeping the protected ones. */
		mergeRedundantVertices: groupedUndoable((level, action: PayloadAction<{ entityIds: string[]; protectedIds?: string[] }>) => {
			const protectedSet = action.payload.protectedIds ? new Set(action.payload.protectedIds) : undefined;
			for (const entityId of action.payload.entityIds) {
				const entity = findEntity(level, entityId);
				if (!entity || !isPolygonEntity(entity)) continue;
				mergeRedundantVerticesInPlace(entity.params.vertices, protectedSet);
			}
		}),
		cleanEntities: groupedUndoable((level, action: PayloadAction<{ entityIds?: string[] }>) => {
			const ids = action.payload.entityIds ?? level.entities.map((e) => e.id);
			for (const id of ids) {
				cleanEntityInPlace(level, id);
			}
		}),
	},
});

export const {
	startUndoGroup,
	stopUndoGroup,
	undo,
	redo,
	loadLevel,
	replaceLevel,
	clearLevel,
	setLevelName,
	set2StarsTime,
	set3StarsTime,
	orderStarTimings,
	addEntities,
	removeEntities,
	moveEntities,
	reorderEntity,
	setEntityAngle,
	reorderEntities,
	setEntitiesStatic,
	setEntitiesMaterial,
	setEntityRadius,
	setEntityFillColor,
	setEntityOpacity,
	setDoorRightFacing,
	setDoorDestination,
	setHoppiAmmo,
	setTextCopy,
	removeTextLang,
	setTextAlign,
	setTextFontSize,
	commitPolygon,
	insertVertex,
	moveVertices,
	removeVertices,
	mergeRedundantVertices,
	cleanEntities,
} = levelSlice.actions;

export const levelHistorySelectors = levelHistory.getSelectors();

export default levelSlice.reducer;
