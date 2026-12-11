import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, test } from 'vitest';

import sampleLevel from '../sampleLevel.json';
import { AddType, AmmoType } from '../types/entity';
import { initLevelWasmSync, MAX_TIMING, validateLevel } from '../utils/level';
import { deserializePrefab, serializePrefab } from '../utils/serialization';
import { deserializeLevel, serializeLevel } from '../utils/snapshot';
import {
	setAddType,
	setSelection,
	setVertexSelection,
} from './editorSlice';
import { createDefaultEntity, isPolygonEntity } from './geometry';
import {
	createEditorStore,
	selectAvailableModes,
	selectCanRedo,
	selectCanUndo,
	selectLevel,
	selectSelectedEntities,
	createEntityAt,
	selectAndCleanEntities,
} from './index';
import {
	addEntities,
	addVertex,
	cleanEntities,
	cleanSuperposedVertices,
	clearLevel,
	moveEntities,
	moveVertices,
	redo,
	removeEntities,
	removeVertices,
	reorderEntity,
	set2StarsTime,
	set3StarsTime,
	setDoorDestination,
	setHoppiMagazineString,
	setHoppiMode,
	setLevelName,
	setTextCopy,
	startUndoGroup,
	stopUndoGroup,
	undo,
} from './levelSlice';
import { EditorMode } from '../types/editor';

const __dirname = dirname(fileURLToPath(import.meta.url));

beforeAll(() => {
	const wasmPath = resolve(__dirname, '../generated/level/level_bg.wasm');
	initLevelWasmSync(readFileSync(wasmPath));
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
		store.dispatch(setAddType(AddType.normalBlock));
		store.dispatch(createEntityAt({ x: 0, y: 0 }));

		const selected = selectSelectedEntities(store.getState());
		expect(selected).toHaveLength(1);
		const block = selected[0]!;
		expect(isPolygonEntity(block)).toBe(true);
		expect(store.getState().editor.mode).toBe(EditorMode.addVertex);
		expect(selectAvailableModes(store.getState())).toContain(EditorMode.addVertex);

		if (isPolygonEntity(block)) {
			store.dispatch(setVertexSelection({
				entityIds: [block.id],
				vertexIds: [block.params.vertices[0]!.id],
			}));
			expect(store.getState().editor.vertexSelectionIds).toHaveLength(1);
		}

		// Undo removes the newly created block -> middleware prunes both selection lists
		store.dispatch(undo());
		expect(store.getState().editor.selectionIds).toEqual([]);
		expect(store.getState().editor.vertexSelectionIds).toEqual([]);
		expect(selectAvailableModes(store.getState())).not.toContain(EditorMode.addVertex);
	});

	test('vertex editing, superposed vertex cleanup, and invalid entity cleanup', () => {
		const store = createEditorStore();
		const block = createDefaultEntity(AddType.normalBlock, { x: 0, y: 0 }, 60);
		expect(block.kind).toBe('block');
		if (block.kind !== 'block') return;
		expect(block.params.vertices).toHaveLength(1);

		store.dispatch(addEntities([block]));
		store.dispatch(addVertex({ entityId: block.id, pos: { x: 120, y: 0 } }));
		store.dispatch(addVertex({ entityId: block.id, pos: { x: 120, y: 120 } }));
		store.dispatch(addVertex({ entityId: block.id, pos: { x: 0, y: 120 } }));

		const afterAdd = selectLevel(store.getState()).entities.find((e) => e.id === block.id);
		expect(afterAdd?.kind).toBe('block');
		if (afterAdd?.kind !== 'block') return;
		expect(afterAdd.params.vertices).toHaveLength(4);

		// Move vertex 0 onto vertex 1 and clean superposed vertices
		const v0 = afterAdd.params.vertices[0]!;
		const v1 = afterAdd.params.vertices[1]!;
		store.dispatch(moveVertices({
			primaryId: v0.id,
			primaryPos: { x: v1.x, y: v1.y },
			otherIds: [],
		}));
		store.dispatch(cleanSuperposedVertices({ entityId: block.id, protectedIds: [v0.id] }));

		const afterClean = selectLevel(store.getState()).entities.find((e) => e.id === block.id);
		if (afterClean?.kind !== 'block') return;
		expect(afterClean.params.vertices).toHaveLength(3);
		expect(afterClean.params.vertices.some((v) => v.id === v0.id)).toBe(true);

		// Deleting a vertex down to < 3 and deselecting cleans up the invalid polygon
		store.dispatch(setSelection([block.id]));
		store.dispatch(removeVertices([afterClean.params.vertices[0]!.id]));
		store.dispatch(selectAndCleanEntities([]));
		expect(selectLevel(store.getState()).entities.find((e) => e.id === block.id)).toBeUndefined();
	});

	test('star timings enforce 2-star >= 3-star and MAX_TIMING clamping', () => {
		const store = createEditorStore();
		store.dispatch(set2StarsTime(10000));
		store.dispatch(set3StarsTime(5000));
		expect(selectLevel(store.getState()).timings).toEqual([10000, 5000]);

		// Lowering 2-star below 3-star pulls 3-star down
		store.dispatch(set2StarsTime(3000));
		expect(selectLevel(store.getState()).timings).toEqual([3000, 3000]);

		// Raising 3-star above 2-star pulls 2-star up
		store.dispatch(set3StarsTime(8000));
		expect(selectLevel(store.getState()).timings).toEqual([8000, 8000]);

		// Values above MAX_TIMING clamp
		store.dispatch(set2StarsTime(MAX_TIMING + 1e10));
		expect(selectLevel(store.getState()).timings[0]).toBe(MAX_TIMING);
	});

	test('hoppi magazine, door destination, text cleanup, reorder, and clearLevel', () => {
		const store = createEditorStore();
		const hoppi = createDefaultEntity(AddType.player, { x: 0, y: 0 }, 60);
		const door = createDefaultEntity(AddType.endpoint, { x: 100, y: 0 }, 60);
		const text = createDefaultEntity(AddType.text, { x: 200, y: 0 }, 60);

		store.dispatch(addEntities([hoppi, door, text]));
		store.dispatch(setHoppiMode({ id: hoppi.id, mode: 'finite' }));
		store.dispatch(setHoppiMagazineString({ id: hoppi.id, str: 'gbe' }));
		const updatedHoppi = selectLevel(store.getState()).entities.find((e) => e.id === hoppi.id);
		// Magazine is stored in stack order (last element is fired first, so 'gbe' -> [empty, bullet, grenade])
		expect(updatedHoppi?.kind === 'hoppi' && 'magazine' in updatedHoppi.params ? updatedHoppi.params.magazine : null)
			.toEqual([AmmoType.empty, AmmoType.bullet, AmmoType.grenade]);

		store.dispatch(setDoorDestination({
			id: door.id,
			destination: 'https://bombhopper.io/?level=b3cd72ad-e47c-4aac-a720-3ea871d0330c',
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

	test('prefab serializePrefab/deserializePrefab round-trips via LZMA + msgpack + wasm validator', async () => {
		const levelState = deserializeLevel(sampleLevel as Record<string, unknown>);
		const serialized = serializeLevel(levelState);
		const prefab = await serializePrefab(serialized.entities.slice(0, 2));
		expect(prefab.startsWith('data:application/vnd.bombhopperio-prefab+msgpack;compression=lzma;base64,')).toBe(true);
		const roundTripped = await deserializePrefab(prefab);
		expect(roundTripped).toEqual(serialized.entities.slice(0, 2));
	});
});
