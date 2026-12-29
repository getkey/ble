import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';

import { AddType, AmmoType, BlockType } from '../types/entity';
import { EditorMode } from '../types/editor';
import { Tool } from '../types/tool';
import { initLevelWasmSync } from '../utils/level';
import { initPrefabWasmSync } from '../utils/serialization';
import { editorToast } from '../utils/toast';
import { exportValidLevel } from '../utils/snapshot';
import { MAX_SCALE, MIN_SCALE, restoreMode, setMode, setSelection, setSelectSeveral, setTool, setMaterial, setVertexSelection, worldToScreen } from './editorSlice';
import { createDefaultEntity, entityAsAabb } from './geometry';
import {
	addShape,
	cancelDrawing,
	commonMaterial,
	commonStatic,
	createEditorStore,
	createEntityAt,
	cutSelection,
	duplicateSelection,
	editorRedo,
	finishDrawing,
	fitLevel,
	moveCircleEdge,
	pasteFromSystem,
	pickTool,
	placeVertexAt,
	selectLevel,
	selectSelectedEntities,
	startAddingCorners,
	type EditorStore,
} from './index';
import { addEntities, insertVertex, reorderEntities, setEntitiesMaterial, setEntitiesStatic, undo } from './levelSlice';
import type { BlockEntity, EditorEntity, LevelState } from './types';

beforeAll(() => {
	initLevelWasmSync(readFileSync(resolve(import.meta.dirname, '../generated/level/level_bg.wasm')));
	initPrefabWasmSync(readFileSync(resolve(import.meta.dirname, '../generated/prefab/prefab_bg.wasm')));
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

function square(id: string, x: number, type = BlockType.normal, size = 60): BlockEntity {
	return {
		id,
		kind: 'block',
		type,
		params: {
			isStatic: false,
			vertices: [[x, 0], [x + size, 0], [x + size, size], [x, size]].map(([vx, vy], i) => ({ id: `${id}${i}`, x: vx!, y: vy! })),
		},
	};
}
const ball = (): EditorEntity => ({ ...createDefaultEntity(AddType.iceBall, { x: 300, y: 0 }, 60), id: 'ball' });
const door = (): EditorEntity => ({ ...createDefaultEntity(AddType.endpoint, { x: 600, y: 0 }, 60), id: 'door' });

function storeWith(entities: EditorEntity[] = [], gridCellSize = 60): EditorStore {
	const initialLevel: LevelState = { name: 'test', timings: [0, 0], entities };
	return createEditorStore({ initialLevel, gridCellSize });
}
const entitiesOf = (store: EditorStore) => selectLevel(store.getState()).entities;
const ids = (store: EditorStore) => entitiesOf(store).map((e) => e.id);
const steps = (store: EditorStore) => store.getState().level.past.length;
const cornersOf = (entity: EditorEntity | undefined) => (entity?.kind === 'block' || entity?.kind === 'paint'
	? entity.params.vertices.map(({ x, y }) => [x, y])
	: undefined);

describe('tools', () => {
	test('a dragged rectangle is snapped, selected, one undo step, and the tool stays', () => {
		const store = storeWith();
		store.dispatch(pickTool(Tool.shape));
		expect(store.getState().editor.mode).toBe(EditorMode.addBlock);
		store.dispatch(setMaterial(BlockType.ice));
		store.dispatch(addShape({ x: 10, y: 10 }, { x: 130, y: 70 }));

		const [block] = entitiesOf(store);
		expect(block).toMatchObject({ kind: 'block', type: 'ice', params: { isStatic: true } });
		expect(cornersOf(block)).toEqual([[0, 0], [120, 0], [120, 60], [0, 60]]);
		expect(() => exportValidLevel(selectLevel(store.getState()))).not.toThrow();
		expect(steps(store)).toBe(1);
		expect(store.getState().editor).toMatchObject({ tool: Tool.shape, mode: EditorMode.addBlock, selectionIds: [block!.id] });
	});

	test('dragged in any direction, a rectangle is the same', () => {
		const store = storeWith();
		store.dispatch(pickTool(Tool.shape));
		store.dispatch(addShape({ x: 130, y: 70 }, { x: 10, y: 10 }));
		expect(cornersOf(entitiesOf(store)[0])).toEqual([[0, 0], [120, 0], [120, 60], [0, 60]]);
	});

	test('a flat drag adds nothing, and a click is not a rectangle', () => {
		const store = storeWith();
		store.dispatch(pickTool(Tool.shape));
		store.dispatch(addShape({ x: 0, y: 0 }, { x: 120, y: 10 }));
		store.dispatch(addShape({ x: 0, y: 0 }, null));
		expect(entitiesOf(store)).toHaveLength(0);
	});

	test('a clicked circle is one cell wide, 60 without a grid; never paint', () => {
		const store = storeWith();
		store.dispatch(setMaterial('paint'));
		store.dispatch(pickTool(Tool.circle));
		store.dispatch(addShape({ x: 62, y: 58 }, null));
		expect(entitiesOf(store)[0]).toMatchObject({ kind: 'ball', type: 'normal', params: { x: 60, y: 60, radius: 30 } });
		expect(store.getState().editor.material).toBe('paint');

		const free = storeWith([], 0);
		free.dispatch(pickTool(Tool.circle));
		free.dispatch(addShape({ x: 5, y: 5 }, null));
		expect(entitiesOf(free)[0]).toMatchObject({ params: { x: 5, y: 5, radius: 30 } });
	});

	test('a dragged circle goes through the grid point it was dragged to', () => {
		const store = storeWith();
		store.dispatch(pickTool(Tool.circle));
		store.dispatch(addShape({ x: 2, y: 1 }, { x: 178, y: 243 }));
		expect(entitiesOf(store)[0]).toMatchObject({ params: { x: 0, y: 0, radius: 300 } });
		expect(store.getState().editor.edgeHandle?.angle).toBeCloseTo(Math.atan2(240, 180));
		// on its own centre: no circle
		store.dispatch(addShape({ x: 0, y: 0 }, { x: 2, y: 10 }));
		expect(entitiesOf(store)).toHaveLength(1);
		expect(steps(store)).toBe(1);
	});

	test('pulling the edge of a circle sets its radius, never to nothing', () => {
		const store = storeWith([{ id: 'c', kind: 'ball', type: BlockType.normal, params: { isStatic: true, x: 60, y: 60, radius: 30 } }]);
		const radius = () => { const [e] = entitiesOf(store); return e?.kind === 'ball' ? e.params.radius : null; };
		store.dispatch(moveCircleEdge('c', { x: 118, y: 125 }));
		expect(radius()).toBe(84.85); // to 120, 120
		expect(store.getState().editor.edgeHandle).toEqual({ id: 'c', angle: Math.PI / 4 });
		store.dispatch(moveCircleEdge('c', { x: 61, y: 61 }));
		expect(radius()).toBe(84.85);
		expect(() => exportValidLevel(selectLevel(store.getState()))).not.toThrow();
	});

	test('a corner put in an edge goes after the one the edge starts from', () => {
		const store = storeWith([square('a', 0)]);
		store.dispatch(insertVertex({ entityId: 'a', afterId: 'a3', vertex: { id: 'new', x: -30, y: 30 } }));
		expect(cornersOf(entitiesOf(store)[0])).toEqual([[0, 0], [60, 0], [60, 60], [0, 60], [-30, 30]]);
		store.dispatch(insertVertex({ entityId: 'a', afterId: 'gone', vertex: { id: 'x', x: 0, y: 0 } }));
		expect(steps(store)).toBe(1);
	});

	test('Hoppi, Door and Text go back to Select, with the new one selected', () => {
		for (const [tool, kind] of [[Tool.hoppi, 'hoppi'], [Tool.door, 'door'], [Tool.text, 'text']] as const) {
			const store = storeWith();
			store.dispatch(pickTool(tool));
			store.dispatch(createEntityAt({ x: 60, y: 60 }));
			expect(entitiesOf(store)[0]?.kind).toBe(kind);
			expect(store.getState().editor).toMatchObject({ tool: Tool.select, mode: EditorMode.select, selectionIds: [entitiesOf(store)[0]!.id] });
		}
		const store = storeWith();
		store.dispatch(pickTool(Tool.hoppi));
		store.dispatch(createEntityAt({ x: 0, y: 0 }));
		expect(entitiesOf(store)[0]!.params).toMatchObject({ infiniteAmmo: AmmoType.bullet });
	});

	function draw(store: EditorStore, points: Array<[number, number]>): void {
		store.dispatch(pickTool(Tool.shape));
		const [first, ...rest] = points;
		store.dispatch(createEntityAt({ x: first![0], y: first![1] }));
		for (const [x, y] of rest) store.dispatch(placeVertexAt({ x, y }));
	}

	test('a finished shape keeps the Shape tool; picking a tool while drawing finishes the shape', () => {
		const store = storeWith();
		draw(store, [[0, 0], [60, 0], [60, 60], [0, 0]]);
		expect(entitiesOf(store)).toHaveLength(1);
		expect(store.getState().editor).toMatchObject({ tool: Tool.shape, mode: EditorMode.addBlock, draft: null });

		draw(store, [[120, 0], [180, 0], [180, 60]]);
		store.dispatch(pickTool(Tool.select));
		expect(entitiesOf(store)).toHaveLength(2);
		expect(store.getState().editor).toMatchObject({ tool: Tool.select, mode: EditorMode.select, selectionIds: [ids(store)[1]] });
	});

	test('picking a tool is refused while the shape is invalid', () => {
		vi.spyOn(editorToast, 'error').mockReturnValue('');
		const store = storeWith();
		// a spiral: closing it would go through its own edges
		draw(store, [[0, 0], [60, 0], [60, 60], [-60, 60], [-60, -60], [180, -60], [180, 30]]);
		store.dispatch(pickTool(Tool.circle));
		expect(store.getState().editor).toMatchObject({ tool: Tool.shape, mode: EditorMode.addVertex });
		expect(editorToast.error).toHaveBeenCalled();
	});

	test('a cancelled drawing adds nothing, and redo brings it back', () => {
		const store = storeWith();
		draw(store, [[0, 0], [60, 0], [60, 60]]);
		store.dispatch(cancelDrawing());
		expect(store.getState().editor).toMatchObject({ draft: null, tool: Tool.shape, mode: EditorMode.addBlock });
		expect(entitiesOf(store)).toHaveLength(0);
		store.dispatch(editorRedo());
		expect(store.getState().editor.draft?.vertices).toHaveLength(3);
	});

	test('adding corners goes on after the selected corner, and ends back on the same tool', () => {
		const store = storeWith([square('a', 0)]);
		store.dispatch(setSelection(['a']));
		store.dispatch(setVertexSelection({ entityIds: ['a'], vertexIds: ['a0'] }));
		store.dispatch(startAddingCorners('a'));
		expect(store.getState().editor).toMatchObject({ mode: EditorMode.addVertex, draft: { entityId: 'a', anchorId: 'a0' } });
		store.dispatch(placeVertexAt({ x: 30, y: -60 }));
		store.dispatch(finishDrawing());
		expect(cornersOf(entitiesOf(store)[0])).toEqual([[0, 0], [30, -60], [60, 0], [60, 60], [0, 60]]);
		expect(store.getState().editor).toMatchObject({ tool: Tool.select, mode: EditorMode.select });
	});

	test('a tool picked while panning is the one the pan goes back to', () => {
		const store = storeWith();
		store.dispatch(setMode(EditorMode.pan));
		store.dispatch(pickTool(Tool.shape));
		store.dispatch(restoreMode());
		expect(store.getState().editor.mode).toBe(EditorMode.addBlock);
		draw(store, [[0, 0], [60, 0]]);
		store.dispatch(setMode(EditorMode.pan));
		store.dispatch(restoreMode());
		expect(store.getState().editor.mode).toBe(EditorMode.addVertex);
	});

	test('Select several turns off with an empty selection or another tool', () => {
		const store = storeWith([square('a', 0)]);
		store.dispatch(setSelection(['a']));
		store.dispatch(setSelectSeveral(true));
		expect(store.getState().editor.selectSeveral).toBe(true);
		store.dispatch(setSelection([]));
		expect(store.getState().editor.selectSeveral).toBe(false);
		store.dispatch(setSelection(['a']));
		store.dispatch(setSelectSeveral(true));
		store.dispatch(setTool(Tool.shape));
		expect(store.getState().editor.selectSeveral).toBe(false);
	});
});

describe('actions on several objects', () => {
	test('a new material keeps the shape and its place, in one undo step', () => {
		const store = storeWith([square('a', 0), ball(), square('b', 120), door()]);
		store.dispatch(setEntitiesMaterial({ ids: ['a', 'b', 'ball', 'door'], material: 'paint' }));
		expect(ids(store)).toEqual(['a', 'ball', 'b', 'door']);
		expect(entitiesOf(store).map((e) => e.type)).toEqual(['paint', 'ice', 'paint', 'endpoint']);
		expect(entitiesOf(store)[0]).toEqual({ id: 'a', kind: 'paint', type: 'paint', params: { fillColor: 0xffffff, opacity: 1, vertices: square('a', 0).params.vertices } });
		expect(steps(store)).toBe(1);

		store.dispatch(setEntitiesMaterial({ ids: ['a', 'ball'], material: BlockType.deadly }));
		expect(entitiesOf(store)[0]).toEqual({ ...square('a', 0, BlockType.deadly), params: { isStatic: true, vertices: square('a', 0).params.vertices } });
		expect(entitiesOf(store)[1]!.type).toBe('deadly');
		expect(() => exportValidLevel(selectLevel(store.getState()))).not.toThrow();

		const before = steps(store);
		store.dispatch(setEntitiesMaterial({ ids: ['a'], material: BlockType.deadly }));
		expect(steps(store)).toBe(before);
	});

	test('a block that changes material stays fixed or loose', () => {
		const store = storeWith([square('a', 0)]);
		store.dispatch(setEntitiesMaterial({ ids: ['a'], material: BlockType.ice }));
		expect(entitiesOf(store)[0]!.params).toMatchObject({ isStatic: false });
	});

	test('what a selection has in common', () => {
		expect(commonMaterial([square('a', 0), square('b', 60)])).toBe('normal');
		expect(commonMaterial([square('a', 0), ball()])).toBeNull();
		expect(commonMaterial([square('a', 0), door()])).toBeUndefined();
		expect(commonMaterial([])).toBeUndefined();
		expect(commonStatic([square('a', 0), square('b', 60)])).toBe(false);
		expect(commonStatic([square('a', 0), door()])).toBeNull();
		expect(commonStatic([square('a', 0), createDefaultEntity(AddType.text, { x: 0, y: 0 }, 60)])).toBeUndefined();
	});

	test('fixed or loose, together', () => {
		const store = storeWith([square('a', 0), door()]);
		store.dispatch(setEntitiesStatic({ ids: ['a', 'door'], isStatic: true }));
		expect(commonStatic(entitiesOf(store))).toBe(true);
		expect(steps(store)).toBe(1);
	});

	test('to the front and back, keeping their own order', () => {
		const store = storeWith([square('a', 0), square('b', 60), square('c', 120), square('d', 180)]);
		store.dispatch(reorderEntities({ ids: ['c', 'a'], to: 'front' }));
		expect(ids(store)).toEqual(['b', 'd', 'a', 'c']);
		store.dispatch(reorderEntities({ ids: ['a', 'c'], to: 'front' }));
		expect(steps(store)).toBe(1);
		store.dispatch(reorderEntities({ ids: ['c', 'd'], to: 'back' }));
		expect(ids(store)).toEqual(['d', 'c', 'b', 'a']);
	});

	test('duplicates go one cell right and up, on top and selected, in one undo step', () => {
		const store = storeWith([square('a', 0), square('b', 60), door()]);
		store.dispatch(setSelection(['door', 'a']));
		store.dispatch(duplicateSelection());
		const all = entitiesOf(store);
		expect(all.slice(0, 3).map((e) => e.id)).toEqual(['a', 'b', 'door']);
		expect(all.slice(3).map((e) => e.kind)).toEqual(['block', 'door']);
		expect(cornersOf(all[3])).toEqual([[60, -60], [120, -60], [120, 0], [60, 0]]);
		expect(all[4]!.params).toMatchObject({ x: 660, y: -60 });
		expect(store.getState().editor.selectionIds).toEqual([all[3]!.id, all[4]!.id]);
		const vertexIds = all.flatMap((e) => (e.kind === 'block' ? e.params.vertices.map((v) => v.id) : []));
		expect(new Set(vertexIds).size).toBe(vertexIds.length);
		expect(new Set(ids(store)).size).toBe(5);
		store.dispatch(undo());
		expect(ids(store)).toEqual(['a', 'b', 'door']);
	});

	test('without a grid, duplicates move by 20', () => {
		const store = storeWith([ball()], 0);
		store.dispatch(setSelection(['ball']));
		store.dispatch(duplicateSelection());
		expect(entitiesOf(store)[1]!.params).toMatchObject({ x: 320, y: -20 });
	});

	test('the whole level fits in the view', () => {
		const store = storeWith([square('a', -5000), square('b', 7000), door()]);
		store.dispatch(fitLevel());
		const { editor } = store.getState();
		for (const box of entitiesOf(store).map(entityAsAabb)) {
			for (const corner of [{ x: box.pos.x, y: box.pos.y }, { x: box.pos.x + box.w, y: box.pos.y + box.h }]) {
				const { x, y } = worldToScreen(editor, corner);
				expect(x).toBeGreaterThan(0);
				expect(x).toBeLessThan(editor.renderZone.width);
				expect(y).toBeGreaterThan(0);
				expect(y).toBeLessThan(editor.renderZone.height);
			}
		}
		store.dispatch(addEntities([square('far', 1_000_000)]));
		store.dispatch(fitLevel());
		expect(store.getState().editor.scale).toBe(MIN_SCALE);

		const empty = storeWith();
		const before = empty.getState().editor;
		empty.dispatch(fitLevel());
		expect(empty.getState().editor).toBe(before);
		expect(MAX_SCALE).toBeGreaterThan(1);
	});
});

describe('the clipboard', () => {
	function stubClipboard(clipboard: Partial<Clipboard>): void {
		vi.stubGlobal('navigator', { clipboard, platform: '' });
	}

	test('refused: Cut removes nothing, Paste adds nothing, and both say so', async () => {
		const error = vi.spyOn(editorToast, 'error').mockReturnValue('');
		const refuse = () => Promise.reject(new Error('NotAllowedError'));
		stubClipboard({ writeText: refuse, readText: refuse });
		const store = storeWith([square('a', 0)]);
		store.dispatch(setSelection(['a']));
		await store.dispatch(cutSelection());
		await store.dispatch(pasteFromSystem());
		expect(ids(store)).toEqual(['a']);
		expect(error).toHaveBeenCalledTimes(2);
	});

	test('missing altogether (a page without https) is a refusal too', async () => {
		const error = vi.spyOn(editorToast, 'error').mockReturnValue('');
		vi.stubGlobal('navigator', { platform: '' });
		const store = storeWith([square('a', 0)]);
		store.dispatch(setSelection(['a']));
		await store.dispatch(cutSelection());
		await store.dispatch(pasteFromSystem());
		expect(ids(store)).toEqual(['a']);
		expect(error).toHaveBeenCalledTimes(2);
	});

	test('cut then paste from the menu', async () => {
		vi.spyOn(editorToast, 'success').mockReturnValue('');
		let held = '';
		stubClipboard({ writeText: async (text) => { held = text; }, readText: async () => held });
		const store = storeWith([square('a', 0), door()]);
		store.dispatch(setSelection(['a']));
		await store.dispatch(cutSelection());
		expect(ids(store)).toEqual(['door']);
		await store.dispatch(pasteFromSystem());
		expect(entitiesOf(store)).toHaveLength(2);
		expect(selectSelectedEntities(store.getState())[0]?.kind).toBe('block');
	});
});
