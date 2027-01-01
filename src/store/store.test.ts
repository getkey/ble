import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, test, vi } from 'vitest';

import sampleLevel from '../sampleLevel.json';
import { nanoid } from 'nanoid';

import { AddType, AmmoType, BlockType } from '../types/entity';
import { Tool } from '../types/tool';
import { initLevelWasmSync, InvalidLevelError, MAX_TIMING, validateLevel } from '../utils/level';
import { deserializePrefab, initPrefabWasmSync, serializePrefab } from '../utils/serialization';
import { deserializeLevel, parseLevel, serializeEntity, serializeLevel } from '../utils/snapshot';
import {
	setTool,
	setMode,
	setPosition,
	setSelection,
	setVertexSelection,
} from './editorSlice';
import {
	createDefaultEntity,
	hoppiAmmo,
	isPolygonEntity,
	isPolygonValid,
	isPolygonValidAfterMerge,
	moveSlot,
	normalizedEntities,
	selectionAsAabb,
} from './geometry';
import { doorDestinationRegex, type BlockEntity, type HoppiEntity } from './types';
import { levelStorageKey } from '../config';
import { exportableLevel } from '../utils/snapshot';
import { getStorage, setStorage } from '../utils/storage';
import {
	createEditorStore,
	LEVEL_SAVE_DELAY_MS,
	editorRedo,
	editorUndo,
	selectEditorCanRedo,
	finishDrawing,
	getPlacement,
	loadInitialLevelFromStorage,
	loadLevelAndCenter,
	pasteFromClipboard,
	placeVertexAt,
	removeLastDrawnVertex,
	removeVerticesChecked,
	startEditingPolygon,
	selectDrawTarget,
	selectCanRedo,
	selectCanUndo,
	selectLevel,
	createEntityAt,
	selectAndCleanEntities,
} from './index';
import {
	addEntities,
	cleanEntities,
	mergeRedundantVertices,
	clearLevel,
	moveEntities,
	moveVertices,
	redo,
	removeEntities,
	removeVertices,
	reorderEntity,
	orderStarTimings,
	set2StarsTime,
	set3StarsTime,
	setDoorDestination,
	setEntityRadius,
	setHoppiAmmo,
	setLevelName,
	setTextCopy,
	startUndoGroup,
	stopUndoGroup,
	undo,
} from './levelSlice';
import { EditorMode } from '../types/editor';

const __dirname = dirname(fileURLToPath(import.meta.url));

type Store = ReturnType<typeof createEditorStore>;

function blockVertices(store: Store, id: string): Array<{ x: number; y: number }> {
	const entity = selectLevel(store.getState()).entities.find((e) => e.id === id);
	if (!entity || !isPolygonEntity(entity)) return [];
	return entity.params.vertices.map(({ x, y }) => ({ x, y }));
}

function draftVertices(store: Store): Array<{ x: number; y: number }> {
	return (store.getState().editor.draft?.vertices ?? []).map(({ x, y }) => ({ x, y }));
}

function polygon(points: Array<{ x: number; y: number }>): BlockEntity {
	return {
		id: nanoid(),
		kind: 'block',
		type: BlockType.normal,
		params: { isStatic: true, vertices: points.map((p) => ({ id: nanoid(), ...p })) },
	};
}

function square(origin: { x: number; y: number }, size: number): BlockEntity {
	return polygon([
		origin,
		{ x: origin.x + size, y: origin.y },
		{ x: origin.x + size, y: origin.y + size },
		{ x: origin.x, y: origin.y + size },
	]);
}

/** Starts drawing a normal block at `start` in an empty level, like clicking with the add tool. */
function startDrawing(start: { x: number; y: number }, persist = false): { store: Store; draftId: string } {
	const store = createEditorStore({ persist, initialLevel: { name: 'Test', timings: [0, 0], entities: [] } });
	store.dispatch(setTool(Tool.shape));
	store.dispatch(createEntityAt(start));
	return { store, draftId: store.getState().editor.draft!.entityId };
}

function draw(store: Store, points: Array<{ x: number; y: number }>): void {
	for (const point of points) store.dispatch(placeVertexAt(point));
}

beforeAll(() => {
	const wasmPath = resolve(__dirname, '../generated/level/level_bg.wasm');
	initLevelWasmSync(readFileSync(wasmPath));
	return initPrefabWasmSync(readFileSync(resolve(__dirname, '../generated/prefab/prefab_bg.wasm')));
});

describe('RTK editor store + history-adapter undo/redo', () => {
	test('discrete edits push undo steps and undo/redo restores state', () => {
		const store = createEditorStore();
		expect(selectCanUndo(store.getState())).toBe(false);
		expect(selectCanRedo(store.getState())).toBe(false);

		const originalName = selectLevel(store.getState()).name;
		store.dispatch(setLevelName('First'));
		store.dispatch(setLevelName('Second'));

		expect(selectLevel(store.getState()).name).toBe('Second');
		expect(selectCanUndo(store.getState())).toBe(true);

		store.dispatch(undo());
		expect(selectLevel(store.getState()).name).toBe('First');
		expect(selectCanRedo(store.getState())).toBe(true);

		store.dispatch(undo());
		expect(selectLevel(store.getState()).name).toBe(originalName);
		expect(selectCanUndo(store.getState())).toBe(false);

		store.dispatch(redo());
		expect(selectLevel(store.getState()).name).toBe('First');

		// New edit after undo clears redo branch
		store.dispatch(setLevelName('Branch'));
		expect(selectCanRedo(store.getState())).toBe(false);
	});

	test('grouped drag/typing collapses into a single undo/redo step', () => {
		const store = createEditorStore();
		const hoppi = createDefaultEntity(AddType.player, { x: 100, y: 200 }, 60);
		store.dispatch(addEntities([hoppi]));
		expect(selectCanUndo(store.getState())).toBe(true);

		store.dispatch(startUndoGroup());
		// Zero-delta move first should NOT prematurely pause before a real edit
		store.dispatch(moveEntities({ ids: [hoppi.id], dx: 0, dy: 0 }));
		store.dispatch(moveEntities({ ids: [hoppi.id], dx: 10, dy: 0 }));
		store.dispatch(moveEntities({ ids: [hoppi.id], dx: 20, dy: 5 }));
		store.dispatch(moveEntities({ ids: [hoppi.id], dx: 30, dy: 15 }));
		store.dispatch(stopUndoGroup());

		const moved = selectLevel(store.getState()).entities.find((e) => e.id === hoppi.id);
		expect(moved?.kind).toBe('hoppi');
		if (moved?.kind === 'hoppi') {
			expect(moved.params.x).toBe(160);
			expect(moved.params.y).toBe(220);
		}

		// One undo returns all the way to (100, 200)
		store.dispatch(undo());
		const undone = selectLevel(store.getState()).entities.find((e) => e.id === hoppi.id);
		if (undone?.kind === 'hoppi') {
			expect(undone.params.x).toBe(100);
			expect(undone.params.y).toBe(200);
		}

		// One redo returns all the way to (160, 220)
		store.dispatch(redo());
		const redone = selectLevel(store.getState()).entities.find((e) => e.id === hoppi.id);
		if (redone?.kind === 'hoppi') {
			expect(redone.params.x).toBe(160);
			expect(redone.params.y).toBe(220);
		}
	});

	test('no-op focus/blur group records zero undo entries', () => {
		const store = createEditorStore();
		expect(selectCanUndo(store.getState())).toBe(false);

		store.dispatch(startUndoGroup());
		store.dispatch(stopUndoGroup());

		expect(selectCanUndo(store.getState())).toBe(false);
	});

	test('selecting and deselecting a valid entity records zero undo entries and keeps redo intact', () => {
		const store = createEditorStore();
		const firstEntity = selectLevel(store.getState()).entities[0]!;
		expect(selectCanUndo(store.getState())).toBe(false);

		// Select then deselect a valid entity -> triggers selectAndCleanEntities([])
		store.dispatch(selectAndCleanEntities([firstEntity.id]));
		store.dispatch(selectAndCleanEntities([]));
		expect(selectCanUndo(store.getState())).toBe(false);

		// Also verify deselecting does not wipe an existing redo stack
		store.dispatch(setLevelName('Renamed'));
		store.dispatch(undo());
		expect(selectCanRedo(store.getState())).toBe(true);
		store.dispatch(selectAndCleanEntities([firstEntity.id]));
		store.dispatch(selectAndCleanEntities([]));
		expect(selectCanRedo(store.getState())).toBe(true);
	});

	test('starting a new group auto-closes an unclosed previous group', () => {
		const store = createEditorStore();
		const original = selectLevel(store.getState()).name;

		store.dispatch(startUndoGroup());
		store.dispatch(setLevelName('A'));
		store.dispatch(setLevelName('AB'));
		// Blur never fired; new pointerdown starts a new group
		store.dispatch(startUndoGroup());
		store.dispatch(setLevelName('ABC'));
		store.dispatch(setLevelName('ABCD'));
		store.dispatch(stopUndoGroup());

		store.dispatch(undo());
		expect(selectLevel(store.getState()).name).toBe('AB');

		store.dispatch(undo());
		expect(selectLevel(store.getState()).name).toBe(original);
	});
});

describe('Selection pruning & entity/vertex operations', () => {
	test('undoing entity creation prunes dangling selection and vertexSelection IDs', () => {
		const store = createEditorStore();
		const block = square({ x: 0, y: 0 }, 120);
		store.dispatch(addEntities([block]));
		store.dispatch(setVertexSelection({ entityIds: [block.id], vertexIds: [block.params.vertices[0]!.id] }));
		expect(selectDrawTarget(store.getState())?.id).toBe(block.id);
		expect(store.getState().editor.vertexSelectionIds).toHaveLength(1);

		// Undo removes the block -> middleware prunes both selection lists
		store.dispatch(undo());
		expect(store.getState().editor.selectionIds).toEqual([]);
		expect(store.getState().editor.vertexSelectionIds).toEqual([]);
		expect(selectDrawTarget(store.getState())).toBeUndefined();

		// creating a polygon starts a drawing (outside the level) in addVertex mode
		store.dispatch(setTool(Tool.shape));
		store.dispatch(createEntityAt({ x: 0, y: 0 }));
		expect(store.getState().editor.mode).toBe(EditorMode.addVertex);
		expect(store.getState().editor.draft?.vertices).toHaveLength(1);
		expect(selectLevel(store.getState()).entities.filter((e) => e.id === block.id)).toEqual([]);
	});

	test('vertex editing, superposed vertex cleanup, and refused invalid removals', () => {
		const store = createEditorStore();
		const block = square({ x: 0, y: 0 }, 120);
		store.dispatch(addEntities([block]));
		expect(blockVertices(store, block.id)).toHaveLength(4);

		// Move vertex 0 onto vertex 1 and clean superposed vertices
		const [v0, v1] = block.params.vertices;
		store.dispatch(moveVertices({
			primaryId: v0!.id,
			primaryPos: { x: v1!.x, y: v1!.y },
			otherIds: [],
		}));
		store.dispatch(mergeRedundantVertices({ entityIds: [block.id], protectedIds: [v0!.id] }));
		const afterClean = selectLevel(store.getState()).entities.find((e) => e.id === block.id);
		if (afterClean?.kind !== 'block') throw new Error('not a block');
		expect(afterClean.params.vertices).toHaveLength(3);
		expect(afterClean.params.vertices.some((v) => v.id === v0!.id)).toBe(true);

		// Deleting a vertex down to < 3 is refused...
		store.dispatch(setSelection([block.id]));
		store.dispatch(removeVertices([afterClean.params.vertices[0]!.id]));
		expect(blockVertices(store, block.id)).toHaveLength(3);
		// ...but removing all of them removes the polygon
		store.dispatch(removeVertices(afterClean.params.vertices.map((v) => v.id)));
		expect(selectLevel(store.getState()).entities.find((e) => e.id === block.id)).toBeUndefined();

		// invalid polygons can't be added
		const single = createDefaultEntity(AddType.normalBlock, { x: 0, y: 0 }, 60);
		store.dispatch(addEntities([single]));
		expect(selectLevel(store.getState()).entities.find((e) => e.id === single.id)).toBeUndefined();
	});

	test('star timings: typing sets one time; leaving the field puts them in order; MAX_TIMING clamping', () => {
		const store = createEditorStore();
		store.dispatch(set2StarsTime(20000));
		store.dispatch(set3StarsTime(10000));
		expect(selectLevel(store.getState()).timings).toEqual([20000, 10000]);

		// retyping 2 stars as "15": the "1" doesn't drag 3 stars down
		store.dispatch(startUndoGroup());
		store.dispatch(set2StarsTime(1000));
		expect(selectLevel(store.getState()).timings).toEqual([1000, 10000]);
		store.dispatch(set2StarsTime(15000));
		store.dispatch(orderStarTimings('2stars'));
		store.dispatch(stopUndoGroup());
		expect(selectLevel(store.getState()).timings).toEqual([15000, 10000]);

		// left lower than 3 stars: 3 stars follows, in the same undo step
		store.dispatch(startUndoGroup());
		store.dispatch(set2StarsTime(3000));
		store.dispatch(orderStarTimings('2stars'));
		store.dispatch(stopUndoGroup());
		expect(selectLevel(store.getState()).timings).toEqual([3000, 3000]);
		store.dispatch(undo());
		expect(selectLevel(store.getState()).timings).toEqual([15000, 10000]);

		// 3 stars left above 2 stars: 2 stars follows
		store.dispatch(set3StarsTime(18000));
		store.dispatch(orderStarTimings('3stars'));
		expect(selectLevel(store.getState()).timings).toEqual([18000, 18000]);

		// Values above MAX_TIMING clamp
		store.dispatch(set2StarsTime(MAX_TIMING + 1e10));
		expect(selectLevel(store.getState()).timings[0]).toBe(MAX_TIMING);
	});

	test('hoppi ammo: modes, limited start, firing order, undo', () => {
		const store = createEditorStore({ initialLevel: { name: 'Test', timings: [0, 0], entities: [] } });
		const hoppi = createDefaultEntity(AddType.player, { x: 0, y: 0 }, 60);
		store.dispatch(addEntities([hoppi]));
		const params = () => {
			const entity = selectLevel(store.getState()).entities.find((e) => e.id === hoppi.id);
			if (entity?.kind !== 'hoppi') throw new Error('no hoppi');
			return entity.params;
		};

		store.dispatch(setHoppiAmmo({ id: hoppi.id, ammo: { infinite: AmmoType.grenade } }));
		expect(hoppiAmmo(params())).toEqual({ infinite: AmmoType.grenade });
		// an empty slot can't be infinite ammo
		store.dispatch(setHoppiAmmo({ id: hoppi.id, ammo: { infinite: AmmoType.empty } }));
		expect(hoppiAmmo(params())).toEqual({ infinite: AmmoType.grenade });

		const magazine = [AmmoType.bullet, AmmoType.grenade, AmmoType.empty, AmmoType.bullet];
		store.dispatch(setHoppiAmmo({ id: hoppi.id, ammo: { magazine } }));
		expect(hoppiAmmo(params())).toEqual({ magazine });
		expect(params()).toMatchObject({ magazine: [...magazine].reverse() });
		expect(() => validateLevel(exportableLevel(selectLevel(store.getState())))).not.toThrow();

		// switching to infinite drops the magazine; one undo brings it back
		store.dispatch(setHoppiAmmo({ id: hoppi.id, ammo: { infinite: AmmoType.bullet } }));
		expect(hoppiAmmo(params())).toEqual({ infinite: AmmoType.bullet });
		store.dispatch(editorUndo());
		expect(hoppiAmmo(params())).toEqual({ magazine });

		// a magazine with no shots is allowed
		store.dispatch(setHoppiAmmo({ id: hoppi.id, ammo: { magazine: [] } }));
		expect(hoppiAmmo(params())).toEqual({ magazine: [] });
		expect(() => validateLevel(exportableLevel(selectLevel(store.getState())))).not.toThrow();
	});

	test('empty slots after the last shot go when Hoppi is deselected, and never leave the editor', () => {
		const { bullet, grenade, empty } = AmmoType;
		const store = createEditorStore();
		const hoppi = createDefaultEntity(AddType.player, { x: 0, y: 0 }, 60);
		store.dispatch(addEntities([hoppi]));
		const magazine = () => hoppiAmmo((selectLevel(store.getState()).entities.find(({ id }) => id === hoppi.id) as HoppiEntity).params);
		const exported = () => exportableLevel(selectLevel(store.getState())).entities.at(-1)!.params;
		const write = (shots: AmmoType[]) => {
			store.dispatch(selectAndCleanEntities([hoppi.id]));
			store.dispatch(setHoppiAmmo({ id: hoppi.id, ammo: { magazine: shots } }));
		};

		write([empty, bullet, empty, grenade, empty, empty]);
		// still there while the magazine is written: another shot may follow
		expect(magazine()).toEqual({ magazine: [empty, bullet, empty, grenade, empty, empty] });
		// (the level stores the first shot last)
		expect(exported()).toMatchObject({ magazine: [grenade, empty, bullet, empty] });
		store.dispatch(selectAndCleanEntities([]));
		expect(magazine()).toEqual({ magazine: [empty, bullet, empty, grenade] });

		write([empty, empty]);
		expect(exported()).toMatchObject({ magazine: [] });
		store.dispatch(selectAndCleanEntities([]));
		expect(magazine()).toEqual({ magazine: [] });
	});

	test('moveSlot moves a slot to an insertion point', () => {
		expect(moveSlot(['a', 'b', 'c', 'd'], 0, 4)).toEqual(['b', 'c', 'd', 'a']);
		expect(moveSlot(['a', 'b', 'c', 'd'], 3, 0)).toEqual(['d', 'a', 'b', 'c']);
		expect(moveSlot(['a', 'b', 'c', 'd'], 1, 3)).toEqual(['a', 'c', 'b', 'd']);
		expect(moveSlot(['a', 'b', 'c', 'd'], 2, 1)).toEqual(['a', 'c', 'b', 'd']);
		expect(moveSlot(['a', 'b', 'c', 'd'], 1, 1)).toEqual(['a', 'b', 'c', 'd']);
	});

	test('the door destination field takes a level link, new or old, or an id', () => {
		// as the browser matches the field's pattern: the whole value
		const pattern = new RegExp(`^(?:${doorDestinationRegex.source})$`, 'v');
		const id = 'b3cd72ad-e47c-4aac-a720-3ea871d0330c';
		for (const value of [
			`https://bombhopper.io/levels/${id}`,
			`bombhopper.io/levels/${id}`,
			`https://bombhopper.io/?level=${id}`,
			`bombhopper.io/?level=${id}`,
			id,
		]) {
			expect(pattern.exec(value)?.[1], value).toBe(id);
		}
		expect(pattern.test(`https://example.org/levels/${id}`)).toBe(false);
		expect(pattern.test('https://bombhopper.io/levels/')).toBe(false);
	});

	test('hoppi magazine, door destination, text cleanup, reorder, and clearLevel', () => {
		const store = createEditorStore();
		const hoppi = createDefaultEntity(AddType.player, { x: 0, y: 0 }, 60);
		const door = createDefaultEntity(AddType.endpoint, { x: 100, y: 0 }, 60);
		const text = createDefaultEntity(AddType.text, { x: 200, y: 0 }, 60);

		store.dispatch(addEntities([hoppi, door, text]));
		store.dispatch(setHoppiAmmo({ id: hoppi.id, ammo: { magazine: [AmmoType.grenade, AmmoType.bullet, AmmoType.empty] } }));
		const updatedHoppi = selectLevel(store.getState()).entities.find((e) => e.id === hoppi.id);
		// Magazine is stored in stack order (last element is fired first, so firing order g, b, e -> [empty, bullet, grenade])
		expect(updatedHoppi?.kind === 'hoppi' && 'magazine' in updatedHoppi.params ? updatedHoppi.params.magazine : null)
			.toEqual([AmmoType.empty, AmmoType.bullet, AmmoType.grenade]);

		store.dispatch(setDoorDestination({
			id: door.id,
			destination: 'https://bombhopper.io/levels/b3cd72ad-e47c-4aac-a720-3ea871d0330c',
		}));
		const updatedDoor = selectLevel(store.getState()).entities.find((e) => e.id === door.id);
		expect(updatedDoor?.kind === 'door' ? updatedDoor.params.destination : undefined)
			.toBe('b3cd72ad-e47c-4aac-a720-3ea871d0330c');

		// Emptying text copy removes it on cleanEntities
		store.dispatch(setTextCopy({ id: text.id, lang: 'en', text: '' }));
		store.dispatch(cleanEntities({}));
		expect(selectLevel(store.getState()).entities.find((e) => e.id === text.id)).toBeUndefined();

		// Reorder & removeEntities & clearLevel
		store.dispatch(reorderEntity({ id: door.id, position: 0 }));
		expect(selectLevel(store.getState()).entities[0]?.id).toBe(door.id);
		store.dispatch(removeEntities([door.id]));
		expect(selectLevel(store.getState()).entities.find((e) => e.id === door.id)).toBeUndefined();

		store.dispatch(clearLevel());
		expect(selectLevel(store.getState()).entities).toEqual([]);
	});
});

describe('Drawing polygons', () => {
	test('points are inserted in click order (a U drawn in outline order)', () => {
		const { store, draftId } = startDrawing({ x: 0, y: 0 });
		const u = [
			{ x: 60, y: 0 }, { x: 60, y: 120 }, { x: 120, y: 120 }, { x: 120, y: 0 },
			{ x: 180, y: 0 }, { x: 180, y: 180 }, { x: 0, y: 180 },
		];
		draw(store, u);
		// nothing is in the level until it's finished
		expect(selectLevel(store.getState()).entities).toEqual([]);
		expect(draftVertices(store)).toEqual([{ x: 0, y: 0 }, ...u]);
		store.dispatch(placeVertexAt({ x: 0, y: 0 })); // click the first point: finish
		expect(store.getState().editor.mode).toBe(EditorMode.addBlock); // the Shape tool stays
		expect(store.getState().editor.draft).toBeNull();
		expect(blockVertices(store, draftId)).toEqual([{ x: 0, y: 0 }, ...u]);
		expect(store.getState().editor.selectionIds).toEqual([draftId]);
		// a whole drawing is one undo step
		store.dispatch(editorUndo());
		expect(selectLevel(store.getState()).entities).toEqual([]);
	});

	test('a clicked vertex becomes the anchor; continuing an existing polygon from its selected vertex', () => {
		const store = createEditorStore({ initialLevel: { name: 'Test', timings: [0, 0], entities: [] } });
		const block = square({ x: 0, y: 0 }, 120);
		store.dispatch(addEntities([block]));
		// select vertex #1 (0, 0), then draw: points go between #1 and #2
		store.dispatch(setVertexSelection({ entityIds: [block.id], vertexIds: [block.params.vertices[0]!.id] }));
		store.dispatch(setMode(EditorMode.addVertex));
		store.dispatch(placeVertexAt({ x: 60, y: -60 }));
		expect(draftVertices(store)).toEqual([
			{ x: 0, y: 0 }, { x: 60, y: -60 }, { x: 120, y: 0 }, { x: 120, y: 120 }, { x: 0, y: 120 },
		]);
		// clicking (120, 120) makes it the anchor
		store.dispatch(placeVertexAt({ x: 120, y: 120 }));
		store.dispatch(placeVertexAt({ x: 60, y: 180 }));
		expect(draftVertices(store)[4]).toEqual({ x: 60, y: 180 });
		// the level is untouched until Enter
		expect(blockVertices(store, block.id)).toHaveLength(4);
		store.dispatch(finishDrawing());
		expect(blockVertices(store, block.id)).toHaveLength(6);
	});

	test('a new drawing with fewer than 3 points is dropped when finished', () => {
		const { store } = startDrawing({ x: 0, y: 0 });
		draw(store, [{ x: 120, y: 0 }]);
		expect(store.dispatch(finishDrawing())).toBe(true);
		expect(selectLevel(store.getState()).entities).toEqual([]);
		expect(store.getState().editor.mode).toBe(EditorMode.addBlock); // the Shape tool stays
	});

	test('Backspace / undo while drawing remove the last point and step the anchor back', () => {
		const { store } = startDrawing({ x: 0, y: 0 });
		draw(store, [{ x: 120, y: 0 }, { x: 120, y: 120 }, { x: 0, y: 120 }]);
		store.dispatch(removeLastDrawnVertex());
		store.dispatch(editorUndo());
		expect(draftVertices(store)).toEqual([{ x: 0, y: 0 }, { x: 120, y: 0 }]);
		store.dispatch(placeVertexAt({ x: 60, y: 120 }));
		expect(draftVertices(store)[2]).toEqual({ x: 60, y: 120 });
		// removing the only point of a new drawing ends it
		store.dispatch(removeLastDrawnVertex());
		store.dispatch(removeLastDrawnVertex());
		store.dispatch(removeLastDrawnVertex());
		expect(store.getState().editor.draft).toBeNull();
		expect(store.getState().editor.mode).toBe(EditorMode.addBlock); // the Shape tool stays
	});
});

describe('Redo while drawing', () => {
	test('undo then redo restores the points and the anchor', () => {
		const { store } = startDrawing({ x: 0, y: 0 });
		draw(store, [{ x: 120, y: 0 }, { x: 120, y: 120 }, { x: 0, y: 120 }]);
		const before = store.getState().editor.draft!;
		store.dispatch(editorUndo());
		store.dispatch(editorUndo());
		expect(draftVertices(store)).toHaveLength(2);
		expect(selectEditorCanRedo(store.getState())).toBe(true);
		store.dispatch(editorRedo());
		store.dispatch(editorRedo());
		expect(store.getState().editor.draft!.vertices).toEqual(before.vertices);
		expect(store.getState().editor.draft!.anchorId).toBe(before.anchorId);
		expect(selectEditorCanRedo(store.getState())).toBe(false);
	});

	test('placing a point after undo clears redo', () => {
		const { store } = startDrawing({ x: 0, y: 0 });
		draw(store, [{ x: 120, y: 0 }, { x: 120, y: 120 }]);
		store.dispatch(editorUndo());
		draw(store, [{ x: 60, y: 120 }]);
		store.dispatch(editorRedo());
		expect(draftVertices(store)).toEqual([{ x: 0, y: 0 }, { x: 120, y: 0 }, { x: 60, y: 120 }]);
	});

	test('undoing the whole new drawing, then redoing, brings it back', () => {
		const { store } = startDrawing({ x: 0, y: 0 });
		draw(store, [{ x: 120, y: 0 }]);
		store.dispatch(editorUndo());
		store.dispatch(editorUndo());
		expect(store.getState().editor.draft).toBeNull();
		expect(store.getState().editor.mode).toBe(EditorMode.addBlock); // the Shape tool stays
		store.dispatch(editorRedo());
		expect(store.getState().editor.mode).toBe(EditorMode.addVertex);
		expect(draftVertices(store)).toEqual([{ x: 0, y: 0 }]);
		store.dispatch(editorRedo());
		expect(draftVertices(store)).toEqual([{ x: 0, y: 0 }, { x: 120, y: 0 }]);
	});

	test('an emptied drawing survives undo groups that change nothing, not a real level change', () => {
		const { store } = startDrawing({ x: 0, y: 0 });
		draw(store, [{ x: 120, y: 0 }]);
		store.dispatch(editorUndo());
		store.dispatch(editorUndo());
		// focusing a field, or pressing on a shape without moving it
		store.dispatch(startUndoGroup());
		store.dispatch(stopUndoGroup());
		expect(store.getState().editor.abandonedDraft).not.toBeNull();

		store.dispatch(addEntities([square({ x: 600, y: 600 }, 120)]));
		expect(store.getState().editor.abandonedDraft).toBeNull();
	});

	test('redo after finishing a shape goes through the level history', () => {
		const { store, draftId } = startDrawing({ x: 0, y: 0 });
		draw(store, [{ x: 120, y: 0 }, { x: 120, y: 120 }]);
		store.dispatch(finishDrawing());
		store.dispatch(editorUndo());
		expect(selectLevel(store.getState()).entities).toEqual([]);
		store.dispatch(editorRedo());
		expect(blockVertices(store, draftId)).toHaveLength(3);
	});

	test('a pending merge (vertex dropped on its neighbour) is not rendered as invalid', () => {
		const block = square({ x: 0, y: 0 }, 120);
		const [v0, v1] = block.params.vertices;
		const onNeighbour = [{ ...v0!, x: v1!.x, y: v1!.y }, ...block.params.vertices.slice(1)];
		expect(isPolygonValid(onNeighbour)).toBe(false);
		expect(isPolygonValidAfterMerge(onNeighbour)).toBe(true);
		const crossing = [{ ...v0!, x: 240, y: 60 }, ...block.params.vertices.slice(1)];
		expect(isPolygonValidAfterMerge(crossing)).toBe(false);
	});
});

describe('Editing a polygon by double click', () => {
	test('starts editing with new points going into the edge nearest to the click', () => {
		const store = createEditorStore({ initialLevel: { name: 'Test', timings: [0, 0], entities: [] } });
		const block = square({ x: 0, y: 0 }, 120);
		store.dispatch(addEntities([block]));
		// near the right edge (120, 0) -> (120, 120)
		store.dispatch(startEditingPolygon(block.id, { x: 110, y: 60 }));
		expect(store.getState().editor.mode).toBe(EditorMode.addVertex);
		expect(store.getState().editor.selectionIds).toEqual([block.id]);
		expect(store.getState().editor.draft?.anchorId).toBe(block.params.vertices[1]!.id);
		store.dispatch(placeVertexAt({ x: 180, y: 60 }));
		store.dispatch(finishDrawing());
		expect(blockVertices(store, block.id)).toEqual([
			{ x: 0, y: 0 }, { x: 120, y: 0 }, { x: 180, y: 60 }, { x: 120, y: 120 }, { x: 0, y: 120 },
		]);
	});

	test('finishing without changes adds no undo step', () => {
		const store = createEditorStore({ initialLevel: { name: 'Test', timings: [0, 0], entities: [] } });
		const block = square({ x: 0, y: 0 }, 120);
		store.dispatch(addEntities([block]));
		const before = selectLevel(store.getState());
		store.dispatch(startEditingPolygon(block.id, { x: 60, y: 0 }));
		store.dispatch(finishDrawing());
		expect(selectLevel(store.getState())).toBe(before);
	});
});

describe('Polygons always stay valid', () => {
	test('points that make the drawn path cross itself, double back or repeat are refused', () => {
		const { store } = startDrawing({ x: 0, y: 0 });
		draw(store, [{ x: 60, y: 0 }]);
		// doubling back along the last edge
		expect(getPlacement(store.getState(), { x: 30, y: 0 }).kind).toBe('blocked');
		expect(getPlacement(store.getState(), { x: -60, y: 0 }).kind).toBe('blocked');
		draw(store, [{ x: 120, y: 0 }]); // straight on: merged (see below)

		draw(store, [{ x: 60, y: 120 }, { x: 120, y: 120 }]);
		// (120, 120) -> (30, -60) would cross (0, 0)-(120, 0)
		expect(getPlacement(store.getState(), { x: 30, y: -60 }).kind).toBe('blocked');
		draw(store, [{ x: 30, y: -60 }]);
		expect(draftVertices(store)).toHaveLength(4);
		// repeating a point
		expect(getPlacement(store.getState(), { x: 60, y: 120 }).kind).toBe('setAnchor');
	});

	test('a point continuing the last edge in a straight line merges the point in between', () => {
		const { store } = startDrawing({ x: 0, y: 0 });
		draw(store, [{ x: 60, y: 0 }, { x: 120, y: 0 }]);
		expect(draftVertices(store)).toEqual([{ x: 0, y: 0 }, { x: 120, y: 0 }]);
		// the reported case: (780, 600) -> (840, 480) -> (900, 360) are on one line
		const reported = startDrawing({ x: 480, y: 240 });
		draw(reported.store, [{ x: 960, y: 240 }, { x: 960, y: 480 }, { x: 780, y: 600 }, { x: 840, y: 480 }, { x: 900, y: 360 }]);
		expect(draftVertices(reported.store)).toEqual([
			{ x: 480, y: 240 }, { x: 960, y: 240 }, { x: 960, y: 480 }, { x: 780, y: 600 }, { x: 900, y: 360 },
		]);
		reported.store.dispatch(finishDrawing());
		expect(blockVertices(reported.store, reported.draftId)).toHaveLength(5);

		// undo brings the merged point back, redo merges it again
		store.dispatch(editorUndo());
		expect(draftVertices(store)).toEqual([{ x: 0, y: 0 }, { x: 60, y: 0 }]);
		store.dispatch(editorRedo());
		expect(draftVertices(store)).toEqual([{ x: 0, y: 0 }, { x: 120, y: 0 }]);
	});

	test('points made collinear by closing the shape are merged when finishing', () => {
		const { store, draftId } = startDrawing({ x: 60, y: 0 });
		// the last point (0, 0) continues straight into the first edge (0, 0) -> (60, 0) -> ...
		draw(store, [{ x: 120, y: 0 }, { x: 120, y: 120 }, { x: 0, y: 120 }, { x: 0, y: 0 }]);
		expect(getPlacement(store.getState(), { x: 60, y: 0 })).toMatchObject({ kind: 'close', closable: true });
		store.dispatch(finishDrawing());
		expect(blockVertices(store, draftId)).toHaveLength(4);
		expect(blockVertices(store, draftId)).not.toContainEqual({ x: 60, y: 0 });
	});

	test('finishing an invalid closed shape is refused; Escape again discards it', () => {
		const { store } = startDrawing({ x: 0, y: 0 });
		// a Z: a valid open path, but closing it from (120, 120) back to (0, 0) crosses (120, 0)-(0, 120)
		draw(store, [{ x: 120, y: 0 }, { x: 0, y: 120 }, { x: 120, y: 120 }]);
		expect(draftVertices(store)).toHaveLength(4);
		const placement = getPlacement(store.getState(), { x: 0, y: 0 });
		expect(placement).toMatchObject({ kind: 'close', closable: false });
		expect(store.dispatch(finishDrawing())).toBe(false);
		expect(store.getState().editor.mode).toBe(EditorMode.addVertex);
		expect(store.getState().editor.draft?.discardArmed).toBe(true);
		expect(selectLevel(store.getState()).entities).toEqual([]);
		expect(store.dispatch(finishDrawing({ discard: true }))).toBe(true);
		expect(selectLevel(store.getState()).entities).toEqual([]);
		expect(store.getState().editor.draft).toBeNull();
	});

	test('a drag that would make a polygon invalid is skipped, merging onto a neighbour still works', () => {
		const store = createEditorStore({ initialLevel: { name: 'Test', timings: [0, 0], entities: [] } });
		const block = square({ x: 0, y: 0 }, 120);
		store.dispatch(addEntities([block]));
		const { id } = block;
		const [v0, v1] = block.params.vertices;

		// (0, 0) -> (240, 60): crosses (120, 0)-(120, 120)
		store.dispatch(moveVertices({ primaryId: v0!.id, primaryPos: { x: 240, y: 60 }, otherIds: [] }));
		expect(blockVertices(store, id)[0]).toEqual({ x: 0, y: 0 });
		// onto the line between its neighbours (0, 120) and (120, 0): allowed mid-drag, it would merge on release
		store.dispatch(moveVertices({ primaryId: v0!.id, primaryPos: { x: 60, y: 60 }, otherIds: [] }));
		expect(blockVertices(store, id)[0]).toEqual({ x: 60, y: 60 });
		// a valid spot is accepted
		store.dispatch(moveVertices({ primaryId: v0!.id, primaryPos: { x: -60, y: -60 }, otherIds: [] }));
		expect(blockVertices(store, id)[0]).toEqual({ x: -60, y: -60 });
		// onto its neighbour: merged on release
		store.dispatch(moveVertices({ primaryId: v0!.id, primaryPos: { x: v1!.x, y: v1!.y }, otherIds: [] }));
		store.dispatch(mergeRedundantVertices({ entityIds: [id], protectedIds: [v0!.id] }));
		expect(blockVertices(store, id)).toEqual([{ x: 120, y: 0 }, { x: 120, y: 120 }, { x: 0, y: 120 }]);
		// the resulting triangle can't merge down to 2 vertices
		store.dispatch(moveVertices({ primaryId: v0!.id, primaryPos: { x: 120, y: 120 }, otherIds: [] }));
		expect(blockVertices(store, id)[0]).toEqual({ x: 120, y: 0 });
	});

	test('dragging a vertex so points line up merges the redundant one on release', () => {
		const store = createEditorStore({ initialLevel: { name: 'Test', timings: [0, 0], entities: [] } });
		const drag = (id: string, primaryId: string, pos: { x: number; y: number }) => {
			store.dispatch(startUndoGroup());
			store.dispatch(moveVertices({ primaryId, primaryPos: pos, otherIds: [] }));
			store.dispatch(mergeRedundantVertices({ entityIds: [id], protectedIds: [primaryId] }));
			store.dispatch(stopUndoGroup());
		};

		// flattening: the dragged vertex lands on the line between its neighbours and goes away
		const pentagon = polygon([{ x: 0, y: 0 }, { x: 120, y: 0 }, { x: 120, y: 120 }, { x: 60, y: 180 }, { x: 0, y: 120 }]);
		store.dispatch(addEntities([pentagon]));
		drag(pentagon.id, pentagon.params.vertices[3]!.id, { x: 60, y: 120 });
		expect(blockVertices(store, pentagon.id)).toEqual([{ x: 0, y: 0 }, { x: 120, y: 0 }, { x: 120, y: 120 }, { x: 0, y: 120 }]);
		// one undo restores the original
		store.dispatch(undo());
		expect(blockVertices(store, pentagon.id)).toHaveLength(5);

		// extending an edge: the neighbour left in the middle of a straight edge goes away, the dragged vertex stays
		const arrow = polygon([{ x: 0, y: 0 }, { x: 120, y: 0 }, { x: 180, y: 60 }, { x: 120, y: 120 }, { x: 0, y: 120 }]);
		store.dispatch(addEntities([arrow]));
		drag(arrow.id, arrow.params.vertices[2]!.id, { x: 240, y: 0 });
		expect(blockVertices(store, arrow.id)).toEqual([{ x: 0, y: 0 }, { x: 240, y: 0 }, { x: 120, y: 120 }, { x: 0, y: 120 }]);

		// crossing another edge is still skipped
		const before = blockVertices(store, arrow.id);
		drag(arrow.id, arrow.params.vertices[3]!.id, { x: 120, y: -60 });
		expect(blockVertices(store, arrow.id)).toEqual(before);
	});

	test('removing vertices that would make a polygon invalid is refused, keeping the selection', () => {
		const store = createEditorStore({ initialLevel: { name: 'Test', timings: [0, 0], entities: [] } });
		// a square can't lose 2 of its 4 vertices
		const block = square({ x: 0, y: 0 }, 120);
		store.dispatch(addEntities([block]));
		const before = selectLevel(store.getState());
		const twoVertices = block.params.vertices.slice(0, 2).map((v) => v.id);
		store.dispatch(setVertexSelection({ entityIds: [block.id], vertexIds: twoVertices }));
		store.dispatch(removeVerticesChecked(twoVertices));
		expect(selectLevel(store.getState())).toBe(before);
		// the vertices are still there: so is their selection
		expect(store.getState().editor.vertexSelectionIds).toEqual(twoVertices);

		// an accepted removal drops the removed vertex from the selection
		store.dispatch(removeVerticesChecked([twoVertices[0]!]));
		expect(store.getState().editor.vertexSelectionIds).toEqual([twoVertices[1]]);
	});

	test('random edits never leave an invalid polygon in the level', () => {
		let seed = 42;
		const random = () => {
			seed = (seed * 1103515245 + 12345) % 2147483648;
			return seed / 2147483648;
		};
		const gridPoint = () => ({ x: Math.floor(random() * 6) * 60, y: Math.floor(random() * 6) * 60 });
		const { store } = startDrawing({ x: 0, y: 0 });
		for (let i = 0; i < 600; i += 1) {
			const { draft, mode } = store.getState().editor;
			const roll = random();
			if (draft || mode === EditorMode.addVertex) {
				if (roll < 0.7) store.dispatch(placeVertexAt(gridPoint()));
				else if (roll < 0.85) store.dispatch(removeLastDrawnVertex());
				else store.dispatch(finishDrawing({ discard: random() < 0.3 }));
			} else {
				const polygons = selectLevel(store.getState()).entities.filter(isPolygonEntity);
				if (roll < 0.3 || polygons.length === 0) {
					store.dispatch(setTool(Tool.shape));
					store.dispatch(createEntityAt(gridPoint()));
				} else {
					const entity = polygons[Math.floor(random() * polygons.length)]!;
					const v = entity.params.vertices[Math.floor(random() * entity.params.vertices.length)]!;
					if (roll < 0.8) {
						// like a vertex drag: one undo group, superposed vertices merged on release
						store.dispatch(startUndoGroup());
						store.dispatch(moveVertices({ primaryId: v.id, primaryPos: gridPoint(), otherIds: [] }));
						store.dispatch(mergeRedundantVertices({ entityIds: [entity.id], protectedIds: [v.id] }));
						store.dispatch(stopUndoGroup());
					} else if (roll < 0.9) {
						store.dispatch(removeVertices([v.id]));
					} else {
						store.dispatch(editorUndo());
					}
				}
			}
			for (const entity of selectLevel(store.getState()).entities) {
				if (isPolygonEntity(entity)) expect(isPolygonValid(entity.params.vertices)).toBe(true);
			}
		}
		expect(() => validateLevel(exportableLevel(selectLevel(store.getState())))).not.toThrow();
	});

	test('drawings in progress are never exported or persisted', () => {
		vi.useFakeTimers();
		const { store, draftId } = startDrawing({ x: 0, y: 0 }, true);
		draw(store, [{ x: 120, y: 0 }]);
		vi.runAllTimers();
		expect(exportableLevel(selectLevel(store.getState())).entities).toEqual([]);
		expect((getStorage(levelStorageKey) as { entities: unknown[] } | null)?.entities ?? []).toEqual([]);

		draw(store, [{ x: 120, y: 120 }]);
		vi.runAllTimers();
		expect((getStorage(levelStorageKey) as { entities: unknown[] } | null)?.entities ?? []).toEqual([]);
		store.dispatch(finishDrawing());
		vi.runAllTimers();
		vi.useRealTimers();
		const persisted = getStorage(levelStorageKey) as { entities: unknown[] };
		expect(persisted.entities).toHaveLength(1);
		expect(() => validateLevel(persisted)).not.toThrow();
		expect(blockVertices(store, draftId)).toHaveLength(3);
	});

	test('autosave waits for the edits to settle', () => {
		vi.useFakeTimers();
		const savedBefore = getStorage(levelStorageKey);
		const store = createEditorStore({ persist: true, initialLevel: { name: 'Saved', timings: [0, 0], entities: [] } });
		const block = square({ x: 0, y: 0 }, 120);
		store.dispatch(addEntities([block]));
		// a drag: many changes, no save yet
		store.dispatch(startUndoGroup());
		for (let i = 1; i <= 20; i++) store.dispatch(moveEntities({ ids: [block.id], dx: 1, dy: 0 }));
		store.dispatch(stopUndoGroup());
		expect(getStorage(levelStorageKey)).toEqual(savedBefore);
		vi.advanceTimersByTime(LEVEL_SAVE_DELAY_MS);
		vi.useRealTimers();
		const persisted = getStorage(levelStorageKey) as { entities: Array<{ params: { vertices: Array<{ x: number }> } }> };
		expect(persisted.entities[0]!.params.vertices.map((v) => v.x)).toEqual(block.params.vertices.map((v) => v.x + 20));
	});

	test('an emptied level name still autosaves and exports, with the default name', () => {
		vi.useFakeTimers();
		const store = createEditorStore({ persist: true, initialLevel: { name: 'Mine', timings: [0, 0], entities: [] } });
		store.dispatch(setLevelName(''));
		store.dispatch(addEntities([square({ x: 0, y: 0 }, 120)]));
		vi.runAllTimers();
		vi.useRealTimers();
		const persisted = getStorage(levelStorageKey) as { name: string; entities: unknown[] };
		expect(persisted.name).toBe('My level');
		expect(persisted.entities).toHaveLength(1);
		expect(() => validateLevel(exportableLevel(selectLevel(store.getState())))).not.toThrow();
		// the field itself stays empty while typing
		expect(selectLevel(store.getState()).name).toBe('');
	});

	test('a circle radius <= 0 is refused', () => {
		const store = createEditorStore({ initialLevel: { name: 'Test', timings: [0, 0], entities: [] } });
		const ball = createDefaultEntity(AddType.normalBall, { x: 0, y: 0 }, 60);
		store.dispatch(addEntities([ball]));
		store.dispatch(setEntityRadius({ id: ball.id, radius: 0 }));
		store.dispatch(setEntityRadius({ id: ball.id, radius: Number.NaN }));
		const after = selectLevel(store.getState()).entities.find((e) => e.id === ball.id);
		expect(after?.kind === 'ball' ? after.params.radius : undefined).toBe(30);
	});

	test('an invalid host level is not loaded', () => {
		const store = createEditorStore({ initialLevel: { name: 'Keep', timings: [0, 0], entities: [] } });
		store.dispatch(loadLevelAndCenter({
			name: 'Bad',
			timings: [0, 0],
			entities: [{ type: 'normal', params: { isStatic: true, vertices: [{ x: 0, y: 0 }, { x: 1, y: 0 }] } }],
		}));
		expect(selectLevel(store.getState()).name).toBe('Keep');
	});
});

describe('Snapshot serialization & wasm validation', () => {
	test('sampleLevel round-trips through deserializeLevel/serializeLevel and passes validateLevel', () => {
		const levelState = deserializeLevel(sampleLevel as Record<string, unknown>);
		const serialized = serializeLevel(levelState);
		expect(() => validateLevel(serialized)).not.toThrow();
		expect(serialized.formatVersion).toBe(0);
		expect(serialized.name).toBe(sampleLevel.name);
		expect(serialized.timings).toEqual(sampleLevel.timings);
		expect(serialized.entities).toHaveLength(sampleLevel.entities.length);
	});

	test('the default level is sent to the game exactly as it is, whatever the grid', () => {
		// its cube lands on Hoppi's head, centred: moving the level, even by whole cells, changes the physics' rounding
		// and where the cube lands
		const { entities } = deserializeLevel(sampleLevel as Record<string, unknown>);
		for (const cell of [60, 50, 7, 0]) {
			expect(normalizedEntities(entities, cell).offset).toEqual({ x: 0, y: 0 });
		}
	});

	test('levels and prefabs made before empty last slots were refused open without them', async () => {
		const hoppi = (magazine: string[]) => ({ type: 'player', params: { x: 0, y: 0, angle: 0, magazine } });
		const old = { name: 'Old', timings: [2, 1], entities: [hoppi(['empty', 'empty', 'bullet', 'empty', 'grenade']), hoppi(['empty'])] };
		const magazines = [{ params: { magazine: ['bullet', 'empty', 'grenade'] } }, { params: { magazine: [] } }];
		expect(() => validateLevel(old)).toThrow();
		expect(serializeLevel(parseLevel(old)).entities).toMatchObject(magazines);
		expect(await deserializePrefab(await serializePrefab(old.entities as never))).toMatchObject(magazines);
		// what isn't a level is still reported, not crashed on
		expect(() => parseLevel({ name: 'x', timings: [2, 1], entities: [null, { params: { magazine: 3 } }] })).toThrow(InvalidLevelError);
	});

	test('prefab serializePrefab/deserializePrefab round-trips through the prefab wasm and the validator', async () => {
		const levelState = deserializeLevel(sampleLevel as Record<string, unknown>);
		const serialized = serializeLevel(levelState);
		const prefab = await serializePrefab(serialized.entities.slice(0, 2));
		expect(prefab.startsWith('data:application/vnd.bombhopperio-prefab+msgpack;compression=lzma;base64,')).toBe(true);
		const roundTripped = await deserializePrefab(prefab);
		expect(roundTripped).toEqual(serialized.entities.slice(0, 2));
	});

	test('pastes the prefabs the earlier JS clipboard code wrote', async () => {
		const fixtures = JSON.parse(readFileSync(resolve(__dirname, '../../crates/level/tests/prefab/prefabs.json'), 'utf8')) as
			Array<{ name: string; entities: unknown; prefab: string }>;
		for (const { entities, prefab } of fixtures) {
			expect(await deserializePrefab(prefab)).toEqual(entities);
		}
		await expect(deserializePrefab('hello')).rejects.toThrow('not a prefab');
	});

	test('pasting moves the copy by whole grid cells, so it stays on the grid', async () => {
		const store = createEditorStore({ initialLevel: { name: 'Test', timings: [0, 0], entities: [] } });
		// one cell wide: its centre is half a cell off the grid
		const block = square({ x: 0, y: 0 }, 60);
		const prefab = await serializePrefab([serializeEntity(block)]);
		store.dispatch(setPosition({ x: 1000, y: 1000 }));
		store.dispatch(pasteFromClipboard(prefab));
		await vi.waitFor(() => expect(selectLevel(store.getState()).entities).toHaveLength(1));
		const pasted = selectLevel(store.getState()).entities[0] as BlockEntity;
		for (const { x, y } of pasted.params.vertices) {
			expect(x % 60).toBe(0);
			expect(y % 60).toBe(0);
		}
		// as close to the view centre as the grid allows
		const xs = pasted.params.vertices.map((v) => v.x);
		expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(1000, -2);
	});
});

describe('normalizedEntities', () => {
	const far = () => [
		createDefaultEntity(AddType.normalBlock, { x: 1_000_020, y: -499_990 }, 60),
		createDefaultEntity(AddType.normalBall, { x: 1_000_300, y: -499_700 }, 60),
		createDefaultEntity(AddType.player, { x: 1_000_150, y: -499_800 }, 60),
	];
	const relative = (entities: ReturnType<typeof far>) => {
		const { pos } = selectionAsAabb(entities);
		return entities.map((e) => (isPolygonEntity(e)
			? e.params.vertices.map((v) => [v.x - pos.x, v.y - pos.y])
			: [e.params.x - pos.x, e.params.y - pos.y]));
	};

	test('moves the top-left corner into the first grid cell, by whole cells', () => {
		const entities = far();
		const before = selectionAsAabb(entities).pos;
		const { entities: moved, offset } = normalizedEntities(entities, 60);
		const { pos } = selectionAsAabb(moved);
		expect(pos.x).toBeGreaterThanOrEqual(0);
		expect(pos.x).toBeLessThan(60);
		expect(pos.y).toBeGreaterThanOrEqual(0);
		expect(pos.y).toBeLessThan(60);
		expect(Math.abs((before.x - pos.x) % 60)).toBe(0);
		expect(Math.abs((before.y - pos.y) % 60)).toBe(0);
		expect(offset).toEqual({ x: pos.x - before.x, y: pos.y - before.y });
		expect(relative(moved)).toEqual(relative(entities));
		// copies: the originals stay where they were
		expect(selectionAsAabb(entities).pos).toEqual(before);
	});

	test('without a grid, by whole units', () => {
		const moved = normalizedEntities(far(), 0).entities;
		const { pos } = selectionAsAabb(moved);
		expect(pos.x).toBeGreaterThanOrEqual(0);
		expect(pos.x).toBeLessThan(1);
		expect(pos.y).toBeGreaterThanOrEqual(0);
		expect(pos.y).toBeLessThan(1);
	});

	test('an empty level stays empty', () => {
		expect(normalizedEntities([], 60)).toEqual({ entities: [], offset: { x: 0, y: 0 } });
	});
});

describe('view centre on load', () => {
	const hoppiAt = (x: number, y: number) => createDefaultEntity(AddType.player, { x, y }, 60);
	const block = () => createDefaultEntity(AddType.normalBlock, { x: 1_000_000, y: 0 }, 60);

	test('a new store is centred on the first Hoppi', () => {
		const store = createEditorStore({
			initialLevel: { name: 'Far', timings: [0, 0], entities: [block(), hoppiAt(1_000_020, -500_040), hoppiAt(0, 0)] },
		});
		expect(store.getState().editor.position).toEqual({ x: 1_000_020, y: -500_040 });
	});

	test('without a Hoppi, on the default centre', () => {
		const store = createEditorStore({ initialLevel: { name: 'None', timings: [0, 0], entities: [block()] } });
		expect(store.getState().editor.position).toEqual({ x: 400, y: 600 });
	});

	test('a level from the host is centred on its first Hoppi', () => {
		const store = createEditorStore();
		store.dispatch(loadLevelAndCenter({
			name: 'Host',
			timings: [0, 0],
			entities: [serializeEntity(hoppiAt(-300, 9_000))],
		}));
		expect(store.getState().editor.position).toEqual({ x: -300, y: 9_000 });
		store.dispatch(loadLevelAndCenter({ name: 'Empty', timings: [0, 0], entities: [] }));
		expect(store.getState().editor.position).toEqual({ x: 400, y: 600 });
	});
});

describe('a saved level that can’t be read (#45)', () => {
	test('is replaced by the default level in storage, so the next start doesn’t ask again', () => {
		const confirm = vi.fn(() => false);
		vi.stubGlobal('window', { confirm });
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		try {
			setStorage(levelStorageKey, { entities: 'not a list' });
			loadInitialLevelFromStorage();
			expect(confirm).toHaveBeenCalledTimes(1);
			expect(getStorage(levelStorageKey)).toEqual(sampleLevel);
			loadInitialLevelFromStorage();
			expect(confirm).toHaveBeenCalledTimes(1);
		} finally {
			vi.unstubAllGlobals();
			vi.restoreAllMocks();
		}
	});
});
