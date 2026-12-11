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

import { AmmoType } from '../types/entity';
import type IPoint from '../types/point';
import type { Align } from '../types/snapshot';
import { clampTiming } from '../utils/level';
import {
	cleanPolygonInPlace,
	cleanSuperposedVerticesInPlace,
	insertVertexAtNearestEdge,
	isFiniteHoppiParams,
	isInfiniteHoppiParams,
	isPolygonEntity,
	magazineFromString,
} from './geometry';
import { doorDestinationRegex, type EditorEntity, type LevelState } from './types';

export const levelHistory = createHistoryAdapter<LevelState>({ limit: 100 });

export type LevelSliceState = HistoryState<LevelState> & {
	inGroup: boolean;
};

const emptyLevel: LevelState = {
	name: 'My level',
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

function cleanEntityInPlace(level: Draft<LevelState>, entityId: string, protectedVertexIds?: ReadonlySet<string>): void {
	const index = level.entities.findIndex((entity) => entity.id === entityId);
	if (index === -1) return;
	const entity = level.entities[index]!;
	if (isPolygonEntity(entity)) {
		const valid = cleanPolygonInPlace(entity.params.vertices, protectedVertexIds);
		if (!valid) {
			level.entities.splice(index, 1);
		}
	} else if (entity.kind === 'text') {
		const hasText = Object.values(entity.params.copy).some((text) => text !== '');
		if (!hasText) {
			level.entities.splice(index, 1);
		}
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
			if (level.entities.length === 0 && level.name === 'My level' && level.timings[0] === 0 && level.timings[1] === 0) {
				return;
			}
			level.entities = [];
			level.name = 'My level';
			level.timings = [0, 0];
		}),
		setLevelName: groupedUndoable((level, action: PayloadAction<string>) => {
			level.name = action.payload;
		}),
		set2StarsTime: groupedUndoable((level, action: PayloadAction<number>) => {
			const ms = clampTiming(action.payload);
			level.timings[0] = ms;
			// 2 stars must always be >= 3 stars
			if (ms < level.timings[1]) {
				level.timings[1] = ms;
			}
		}),
		set3StarsTime: groupedUndoable((level, action: PayloadAction<number>) => {
			const ms = clampTiming(action.payload);
			level.timings[1] = ms;
			// 3 stars must always be <= 2 stars
			if (ms > level.timings[0]) {
				level.timings[0] = ms;
			}
		}),
		addEntities: groupedUndoable((level, action: PayloadAction<EditorEntity[]>) => {
			level.entities.push(...action.payload);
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
				if (!idSet.has(entity.id)) continue;
				if (isPolygonEntity(entity)) {
					for (const vertex of entity.params.vertices) {
						vertex.x += dx;
						vertex.y += dy;
					}
				} else {
					entity.params.x += dx;
					entity.params.y += dy;
				}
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
		setEntityStatic: groupedUndoable((level, action: PayloadAction<{ id: string; isStatic: boolean }>) => {
			const entity = findEntity(level, action.payload.id);
			if (!entity || !('isStatic' in entity.params)) return;
			entity.params.isStatic = action.payload.isStatic;
		}),
		setEntityRadius: groupedUndoable((level, action: PayloadAction<{ id: string; radius: number }>) => {
			const entity = findEntity(level, action.payload.id);
			if (!entity || entity.kind !== 'ball') return;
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
		setHoppiMode: groupedUndoable((level, action: PayloadAction<{ id: string; mode: 'infinite' | 'finite' }>) => {
			const entity = findEntity(level, action.payload.id);
			if (!entity || entity.kind !== 'hoppi') return;
			const { isStatic, angle, x, y } = entity.params;
			if (action.payload.mode === 'infinite' && !isInfiniteHoppiParams(entity.params)) {
				entity.params = { isStatic, angle, x, y, infiniteAmmo: AmmoType.bullet };
			} else if (action.payload.mode === 'finite' && !isFiniteHoppiParams(entity.params)) {
				entity.params = { isStatic, angle, x, y, magazine: [AmmoType.bullet] };
			}
		}),
		setHoppiInfiniteAmmo: groupedUndoable((level, action: PayloadAction<{ id: string; ammo: AmmoType }>) => {
			const entity = findEntity(level, action.payload.id);
			if (!entity || entity.kind !== 'hoppi' || !isInfiniteHoppiParams(entity.params)) return;
			entity.params.infiniteAmmo = action.payload.ammo;
		}),
		setHoppiMagazineString: groupedUndoable((level, action: PayloadAction<{ id: string; str: string }>) => {
			const entity = findEntity(level, action.payload.id);
			if (!entity || entity.kind !== 'hoppi' || !isFiniteHoppiParams(entity.params)) return;
			entity.params.magazine = magazineFromString(action.payload.str);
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
		addVertex: groupedUndoable((level, action: PayloadAction<{ entityId: string; pos: IPoint }>) => {
			const entity = findEntity(level, action.payload.entityId);
			if (!entity || !isPolygonEntity(entity)) return;
			insertVertexAtNearestEdge(entity.params.vertices, action.payload.pos);
		}),
		moveVertices: groupedUndoable((level, action: PayloadAction<{
			primaryId: string;
			primaryPos: IPoint;
			otherIds: string[];
		}>) => {
			const { primaryId, primaryPos, otherIds } = action.payload;
			let dx = 0;
			let dy = 0;
			let found = false;
			for (const entity of level.entities) {
				if (!isPolygonEntity(entity)) continue;
				const primary = entity.params.vertices.find((v) => v.id === primaryId);
				if (primary) {
					dx = primaryPos.x - primary.x;
					dy = primaryPos.y - primary.y;
					primary.x = primaryPos.x;
					primary.y = primaryPos.y;
					found = true;
					break;
				}
			}
			if (!found || (dx === 0 && dy === 0)) return;
			const otherSet = new Set(otherIds);
			otherSet.delete(primaryId);
			if (otherSet.size === 0) return;
			for (const entity of level.entities) {
				if (!isPolygonEntity(entity)) continue;
				for (const vertex of entity.params.vertices) {
					if (otherSet.has(vertex.id)) {
						vertex.x += dx;
						vertex.y += dy;
					}
				}
			}
		}),
		removeVertices: groupedUndoable((level, action: PayloadAction<string[]>) => {
			const ids = new Set(action.payload);
			for (let i = level.entities.length - 1; i >= 0; i -= 1) {
				const entity = level.entities[i]!;
				if (!isPolygonEntity(entity)) continue;
				const remaining = entity.params.vertices.filter((v) => !ids.has(v.id));
				if (remaining.length === entity.params.vertices.length) continue;
				if (remaining.length === 0) {
					level.entities.splice(i, 1);
				} else {
					entity.params.vertices = remaining;
				}
			}
		}),
		cleanSuperposedVertices: groupedUndoable((level, action: PayloadAction<{ entityId: string; protectedIds?: string[] }>) => {
			const entity = findEntity(level, action.payload.entityId);
			if (!entity || !isPolygonEntity(entity)) return;
			const protectedSet = action.payload.protectedIds ? new Set(action.payload.protectedIds) : undefined;
			cleanSuperposedVerticesInPlace(entity.params.vertices, protectedSet);
		}),
		cleanEntities: groupedUndoable((level, action: PayloadAction<{ entityIds?: string[]; protectedVertexIds?: string[] }>) => {
			const ids = action.payload.entityIds ?? level.entities.map((e) => e.id);
			const protectedSet = action.payload.protectedVertexIds ? new Set(action.payload.protectedVertexIds) : undefined;
			for (const id of ids) {
				cleanEntityInPlace(level, id, protectedSet);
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
	addEntities,
	removeEntities,
	moveEntities,
	reorderEntity,
	setEntityAngle,
	setEntityStatic,
	setEntityRadius,
	setEntityFillColor,
	setEntityOpacity,
	setDoorRightFacing,
	setDoorDestination,
	setHoppiMode,
	setHoppiInfiniteAmmo,
	setHoppiMagazineString,
	setTextCopy,
	removeTextLang,
	setTextAlign,
	setTextFontSize,
	addVertex,
	moveVertices,
	removeVertices,
	cleanSuperposedVertices,
	cleanEntities,
} = levelSlice.actions;

export const levelHistorySelectors = levelHistory.getSelectors();

export default levelSlice.reducer;
