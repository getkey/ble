// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';

import { createTestStore, renderInEditor } from '../test/renderInEditor';
import type { LayoutKind } from '../hooks/useLayout';
import { setMaterial, setSelection, setVertexSelection } from '../store/editorSlice';
import { createDefaultEntity, hoppiAmmo } from '../store/geometry';
import { addShape, createEntityAt, pickTool, placeVertexAt, selectCanUndo, selectLevel, startEditingPolygon, type EditorStore } from '../store/index';
import { undo } from '../store/levelSlice';
import type { BlockEntity, EditorEntity, HoppiEntity } from '../store/types';
import { EditorMode } from '../types/editor';
import { AddType, AmmoType, BlockType } from '../types/entity';
import { Tool } from '../types/tool';
import Overlays from './Overlays';
import ToolRail from './ToolRail';
import TopBar from './TopBar';

beforeAll(() => {
	// jsdom lays nothing out and has no modal dialogs
	HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
});
afterEach(cleanup);

const button = (name: string) => screen.getByRole('button', { name });
const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name });
const group = (name: string) => within(screen.getByRole('radiogroup', { name }));
const maybe = (role: string, name: string) => screen.queryByRole(role, { name });

function entity(type: AddType, id: string): EditorEntity {
	return { ...createDefaultEntity(type, { x: 0, y: 0 }, 60), id };
}
function block(id: string, type = BlockType.normal): BlockEntity {
	return {
		id,
		kind: 'block',
		type,
		params: { isStatic: true, vertices: [[0, 0], [60, 0], [60, 60], [0, 60]].map(([x, y], i) => ({ id: `${id}${i}`, x: x!, y: y! })) },
	};
}
const paint = (id: string): EditorEntity => ({ id, kind: 'paint', type: 'paint', params: { fillColor: 0xff0000, opacity: 0.5, vertices: block(id).params.vertices } });

function select(entities: EditorEntity[], layout: LayoutKind = 'desktop'): EditorStore {
	const store = createTestStore(entities);
	store.dispatch(setSelection(entities.map((e) => e.id)));
	renderInEditor(<Overlays />, store, { layout });
	return store;
}
const entitiesOf = (store: EditorStore) => selectLevel(store.getState()).entities;

describe('tools and materials', () => {
	test.each<LayoutKind>(['desktop', 'upright', 'sideways'])('the tools are radios named for screen readers (%s)', (layout) => {
		const { store } = renderInEditor(<ToolRail />, undefined, { layout });
		expect(group('Tools').getAllByRole('radio').map((el) => el.getAttribute('aria-label')))
			.toEqual(['Select', 'Shape', 'Circle', 'Hoppi', 'Door', 'Text']);
		expect(radio('Select').checked).toBe(true);
		fireEvent.click(radio('Shape'));
		expect(radio('Shape').checked).toBe(true);
		expect(store.getState().editor).toMatchObject({ tool: Tool.shape, mode: EditorMode.addBlock });
	});

	test('materials show with the tools that draw shapes, circles without paint', () => {
		const { store } = renderInEditor(<Overlays />, createTestStore([]));
		expect(maybe('radiogroup', 'Material')).toBeNull();
		fireEvent.click(radio('Shape'));
		expect(group('Material').getAllByRole('radio').map((el) => el.getAttribute('aria-label')))
			.toEqual(['Normal', 'Ice', 'Bouncy', 'Breakable', 'Fire', 'Paint']);
		fireEvent.click(radio('Paint'));
		expect(store.getState().editor.material).toBe('paint');
		fireEvent.click(radio('Circle'));
		expect(maybe('radio', 'Paint')).toBeNull();
		expect(radio('Normal').checked).toBe(true);
		fireEvent.click(radio('Shape'));
		expect(radio('Paint').checked).toBe(true);
		fireEvent.click(radio('Hoppi'));
		expect(maybe('radiogroup', 'Material')).toBeNull();
	});

	test('the material can still change while the shape is drawn', () => {
		const store = createTestStore([]);
		renderInEditor(<Overlays />, store);
		fireEvent.click(radio('Shape'));
		store.dispatch(createEntityAt({ x: 0, y: 0 }));
		for (const [x, y] of [[60, 0], [60, 60]]) store.dispatch(placeVertexAt({ x: x!, y: y! }));
		fireEvent.click(radio('Paint'));
		fireEvent.click(button('Done'));
		expect(entitiesOf(store)).toMatchObject([{ kind: 'paint', params: { vertices: [{}, {}, {}] } }]);
	});
});

describe('top bar and menu', () => {
	const open = () => fireEvent.click(button('Menu'));
	const items = () => screen.getAllByRole('menuitem').map((el) => el.textContent);

	test('Home, Test and Upload only when the game provides them', () => {
		renderInEditor(<TopBar />);
		expect(maybe('button', 'Home') ?? maybe('button', 'Test') ?? maybe('button', 'Upload')).toBeNull();
		cleanup();
		const host = { onHome: vi.fn(), onTest: vi.fn(), onUpload: vi.fn() };
		renderInEditor(<TopBar />, undefined, { host });
		fireEvent.click(button('Home'));
		fireEvent.click(button('Test'));
		fireEvent.click(button('Upload'));
		expect(host.onHome).toHaveBeenCalledOnce();
		expect(host.onTest.mock.calls[0]![0]).toHaveProperty('entities');
		expect(host.onUpload.mock.calls[0]![0]).toHaveProperty('entities');
	});

	test('the menu per layout: Upload when upright, the grid and Whole level on phones', () => {
		const host = { onUpload: vi.fn() };
		renderInEditor(<TopBar />, undefined, { host });
		open();
		expect(items()).toEqual(['Copy', 'Cut', 'Paste', 'Select all', 'Level settings', 'Import', 'Export', 'Keyboard shortcuts', 'Clear the level']);
		cleanup();
		renderInEditor(<TopBar />, undefined, { host, layout: 'sideways' });
		open();
		expect(items()).toEqual(expect.arrayContaining(['Whole level', 'Grid']));
		expect(items()).not.toContain('Upload');
		cleanup();
		renderInEditor(<TopBar />, undefined, { host, layout: 'upright' });
		expect(maybe('button', 'Upload')).toBeNull();
		open();
		fireEvent.click(screen.getByRole('menuitem', { name: 'Upload' }));
		expect(host.onUpload).toHaveBeenCalledOnce();
	});

	test('Clear empties the level and can be undone; Select all selects', () => {
		const { store } = renderInEditor(<TopBar />, createTestStore([block('a'), entity(AddType.endpoint, 'd')]));
		open();
		fireEvent.click(screen.getByRole('menuitem', { name: 'Select all' }));
		expect(store.getState().editor.selectionIds).toEqual(['a', 'd']);
		open();
		fireEvent.click(screen.getByRole('menuitem', { name: 'Clear the level' }));
		expect(entitiesOf(store)).toEqual([]);
		fireEvent.click(button('Undo'));
		expect(entitiesOf(store)).toHaveLength(2);
	});

	test('the star times are in Level settings, one undo step each', () => {
		const { store } = renderInEditor(<TopBar />, createTestStore([]));
		open();
		fireEvent.click(screen.getByRole('menuitem', { name: 'Level settings' }));
		const [three] = screen.getAllByRole('spinbutton', { hidden: true });
		fireEvent.focus(three!);
		fireEvent.change(three!, { target: { value: '1' } });
		fireEvent.change(three!, { target: { value: '12' } });
		fireEvent.blur(three!);
		// two stars can't take less time than three
		expect(selectLevel(store.getState()).timings).toEqual([12000, 12000]);
		store.dispatch(undo());
		expect(selectLevel(store.getState()).timings).toEqual([0, 0]);
	});
});

describe('undo steps and keys of fields that go away', () => {
	test('a field that disappears with the focus ends its undo step', () => {
		const store = select([entity(AddType.text, 't')]);
		fireEvent.click(button('More options'));
		const size = screen.getByRole('slider', { name: 'Size' });
		fireEvent.focus(size);
		fireEvent.change(size, { target: { value: '50' } });
		act(() => { store.dispatch(setSelection([])); });
		store.dispatch(pickTool(Tool.circle));
		store.dispatch(addShape({ x: 300, y: 300 }, null));
		store.dispatch(undo());
		expect(entitiesOf(store)).toMatchObject([{ params: { fontSize: 50 } }]);
	});

	test('the keys on Hoppi’s shots never go further than the shots', () => {
		const store = select([entity(AddType.player, 'h')]);
		fireEvent.click(radio('Limited'));
		const shot = button('1: Bomb');
		shot.focus();
		expect(fireEvent.keyDown(shot, { key: 'Delete' })).toBe(false);
		const strip = screen.getByRole('group', { name: /shot/i });
		expect(document.activeElement).toBe(strip);
		expect(fireEvent.keyDown(strip, { key: 'Delete' })).toBe(false);
		expect(fireEvent.keyDown(strip, { key: 'Backspace' })).toBe(false);
		fireEvent.keyDown(strip, { key: 'b' });
		expect(hoppiAmmo((entitiesOf(store)[0] as HoppiEntity).params)).toEqual({ magazine: [AmmoType.bullet] });
	});

	test('an empty slot after the last shot says that it goes away', () => {
		select([entity(AddType.player, 'h')]);
		fireEvent.click(radio('Limited'));
		const strip = screen.getByRole('group', { name: /shot/i });
		for (const key of ['e', 'b', 'e']) fireEvent.keyDown(strip, { key });
		const hints = ['2: Empty', '4: Empty'].map((name) => button(name).title);
		expect(hints[0]).toBe('Empty: a click that fires nothing');
		expect(hints[1]).toBe('Goes away unless a shot follows it');
	});

	test('More options closes with a new selection, and stays while the same is selected', () => {
		const store = select([block('a'), block('b')]);
		act(() => { store.dispatch(setSelection(['a'])); });
		fireEvent.click(button('More options'));
		fireEvent.click(radio('Ice'));
		expect(button('More options').getAttribute('aria-expanded')).toBe('true');
		act(() => { store.dispatch(setSelection(['b'])); });
		expect(button('More options').getAttribute('aria-expanded')).toBe('false');
	});
});

describe('selection bar', () => {
	const more = () => fireEvent.click(button('More options'));

	test('a shape: material, fixed or loose; corners and layer under More options', () => {
		const store = select([block('a')]);
		expect(radio('Normal').checked).toBe(true);
		fireEvent.click(radio('Fire'));
		expect(entitiesOf(store)[0]).toMatchObject({ kind: 'block', type: 'deadly' });
		expect(radio('Fixed').checked).toBe(true);
		fireEvent.click(radio('Loose'));
		expect(entitiesOf(store)[0]!.params).toMatchObject({ isStatic: false });
		expect(maybe('spinbutton', 'Layer')).toBeNull();
		more();
		screen.getByRole('spinbutton', { name: 'Layer' });
		act(() => { store.dispatch(startEditingPolygon('a', { x: 0, y: 0 })); });
		expect(button('Remove last corner')).toBeDefined();
		expect(maybe('button', 'Duplicate')).toBeNull();
	});

	test('a circle: no paint; its size is set on its edge, not in a field', () => {
		select([entity(AddType.iceBall, 'c')]);
		expect(radio('Ice').checked).toBe(true);
		expect(maybe('radio', 'Paint')).toBeNull();
		more();
		expect(maybe('spinbutton', 'Radius')).toBeNull();
		screen.getByRole('spinbutton', { name: 'Layer' });
	});

	test('paint: colour and opacity under More options, neither fixed nor loose', () => {
		select([paint('p')]);
		expect(radio('Paint').checked).toBe(true);
		expect(maybe('radio', 'Fixed')).toBeNull();
		more();
		screen.getByLabelText('Fill color');
		screen.getByRole('spinbutton', { name: 'Opacity' });
	});

	test('Hoppi: ammo in the bar, keeping its kind; the rest under More options', () => {
		const store = select([entity(AddType.player, 'h')]);
		const ammo = () => hoppiAmmo((entitiesOf(store)[0] as HoppiEntity).params);
		expect(radio('Infinite').checked).toBe(true);
		fireEvent.click(radio('Grenade'));
		expect(ammo()).toEqual({ infinite: AmmoType.grenade });
		fireEvent.click(radio('Limited'));
		expect(ammo()).toEqual({ magazine: [AmmoType.grenade] });
		fireEvent.click(button('Add a shot'));
		fireEvent.click(screen.getByRole('menuitem', { name: 'Bomb' }));
		expect(ammo()).toEqual({ magazine: [AmmoType.grenade, AmmoType.bullet] });
		fireEvent.click(radio('Infinite'));
		expect(ammo()).toEqual({ infinite: AmmoType.grenade });
		expect(maybe('radio', 'Fixed')).toBeNull();
		more();
		expect(radio('Loose').checked).toBe(true);
		screen.getByRole('spinbutton', { name: 'Angle' });
		screen.getByText(/camera follows/);
	});

	test('a door: where it leads in the bar', () => {
		const store = select([entity(AddType.endpoint, 'd')]);
		const id = 'b3cd72ad-e47c-4aac-a720-3ea871d0330c';
		fireEvent.change(screen.getByRole('textbox', { name: 'Leads to' }), { target: { value: `https://bombhopper.io/levels/${id}` } });
		expect(entitiesOf(store)[0]!.params).toMatchObject({ destination: id });
		radio('Fixed');
		more();
		fireEvent.click(screen.getByRole('checkbox', { name: 'Opens to the right' }));
		expect(entitiesOf(store)[0]!.params).toMatchObject({ rightFacing: true });
	});

	test('a text: one language at a time in the bar, starting with English', () => {
		const store = select([entity(AddType.text, 't')]);
		const copy = () => (entitiesOf(store)[0]!.params as { copy: Record<string, string> }).copy;
		const field = (name: string) => screen.getByRole<HTMLTextAreaElement>('textbox', { name });
		const language = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Language' });
		const write = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });

		expect(language.value).toBe('en');
		write('Text (English)', 'one\ntwo');
		fireEvent.change(language, { target: { value: 'es' } });
		expect(field('Text (Español)').value).toBe('');
		// looking at a language doesn't add it
		expect(copy()).toEqual({ en: 'one\ntwo' });
		write('Text (Español)', 'uno');
		expect(copy()).toEqual({ en: 'one\ntwo', es: 'uno' });
		expect([...language.options].slice(0, 3).map((option) => option.text)).toEqual(['English ✓', 'Español ✓', 'Français']);
		// emptied, it's gone, but its field stays; English always exists
		write('Text (Español)', '');
		expect(copy()).toEqual({ en: 'one\ntwo' });
		expect(field('Text (Español)').value).toBe('');
		fireEvent.change(language, { target: { value: 'en' } });
		write('Text (English)', '');
		expect(copy()).toEqual({ en: '' });
	});

	test('several shapes: no active choice when they differ, one undo step for all', () => {
		const store = select([block('a'), block('b', BlockType.ice)]);
		screen.getByText('2 selected');
		expect(group('Material').getAllByRole<HTMLInputElement>('radio').filter((el) => el.checked)).toEqual([]);
		fireEvent.click(radio('Bouncy'));
		expect(entitiesOf(store).map((e) => e.type)).toEqual(['bouncy', 'bouncy']);
		expect(maybe('button', 'More options')).toBeNull();
		store.dispatch(undo());
		expect(selectCanUndo(store.getState())).toBe(false);
	});

	test('a door among them: fixed or loose, but no material', () => {
		select([block('a'), entity(AddType.endpoint, 'd')]);
		expect(maybe('radiogroup', 'Material')).toBeNull();
		radio('Fixed');
		cleanup();
		select([block('a'), entity(AddType.text, 't')]);
		expect(maybe('radio', 'Fixed')).toBeNull();
	});

	test('duplicate, front, back and delete', () => {
		const store = createTestStore([block('a'), block('b')]);
		store.dispatch(setSelection(['a']));
		renderInEditor(<Overlays />, store);
		fireEvent.click(button('Bring to front'));
		expect(entitiesOf(store).map((e) => e.id)).toEqual(['b', 'a']);
		fireEvent.click(button('Send to back'));
		expect(entitiesOf(store).map((e) => e.id)).toEqual(['a', 'b']);
		fireEvent.click(button('Duplicate'));
		expect(entitiesOf(store)).toHaveLength(3);
		fireEvent.click(button('Delete'));
		expect(entitiesOf(store)).toHaveLength(2);
		expect(maybe('button', 'Delete')).toBeNull();
	});

	test.each<LayoutKind>(['upright', 'sideways'])('on a phone (%s), front and back are under More options, also for several', (layout) => {
		const store = select([block('a'), block('b')], layout);
		store.dispatch(setSelection(['a']));
		expect(maybe('button', 'Bring to front')).toBeNull();
		more();
		fireEvent.click(button('Bring to front'));
		expect(entitiesOf(store).map((e) => e.id)).toEqual(['b', 'a']);
		fireEvent.click(button('Select several'));
		expect(store.getState().editor.selectSeveral).toBe(true);
	});

	test('on a phone, the material of the shape just drawn is also the next one’s', () => {
		const store = createTestStore([block('a')]);
		store.dispatch(pickTool(Tool.shape));
		store.dispatch(setSelection(['a']));
		renderInEditor(<Overlays />, store, { layout: 'upright' });
		fireEvent.click(radio('Ice'));
		expect(entitiesOf(store)[0]!.type).toBe('ice');
		expect(store.getState().editor.material).toBe('ice');
		store.dispatch(setMaterial(BlockType.normal));
	});

	test('a selected corner can be deleted', () => {
		const store = select([block('a')]);
		expect(maybe('button', 'Delete corner')).toBeNull();
		store.dispatch(setVertexSelection({ entityIds: ['a'], vertexIds: ['a1'] }));
		cleanup();
		renderInEditor(<Overlays />, store);
		fireEvent.click(button('Delete corner'));
		expect(entitiesOf(store)[0]!.params).toMatchObject({ vertices: [{ id: 'a0' }, { id: 'a2' }, { id: 'a3' }] });
	});
});
