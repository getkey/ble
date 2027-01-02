import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import { currentDraftStorageKey, levelStorageKey, levelTakenOverStorageKey, unsavedDraftStorageKey } from '../config';
import sampleLevel from '../sampleLevel.json';
import { setTool } from '../store/editorSlice';
import { createDefaultEntity } from '../store/geometry';
import { createEditorStore, createEntityAt, finishDrawing, placeVertexAt, selectCanUndo, selectLevel } from '../store/index';
import { addEntities, setLevelName } from '../store/levelSlice';
import { AddType } from '../types/entity';
import type { SerializedLevel } from '../types/snapshot';
import { Tool } from '../types/tool';
import { initLevelWasmSync, validateLevel } from '../utils/level';
import { getStorage, removeStorage, setStorage } from '../utils/storage';
import { editorToast } from '../utils/toast';
import { LEVEL_SAVE_DELAY_MS, openDraftLibrary } from './library';
import { createLocalDraftStorage, type DraftStorage } from './storage';

const level = (name: string): SerializedLevel => ({ formatVersion: 0, name, timings: [0, 0], entities: [] });

beforeAll(() => {
	initLevelWasmSync(readFileSync(resolve(import.meta.dirname, '../generated/level/level_bg.wasm')));
});
beforeEach(() => {
	vi.useFakeTimers();
	for (const key of ['drafts', currentDraftStorageKey, levelStorageKey, levelTakenOverStorageKey, unsavedDraftStorageKey]) {
		removeStorage(key);
	}
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

/** An editor as it starts, with what earlier ones of the test saved */
async function start(storage: DraftStorage = createLocalDraftStorage()) {
	const store = createEditorStore();
	const library = await openDraftLibrary(storage, store);
	return {
		store,
		library,
		name: () => selectLevel(store.getState()).name,
		rename: (name: string) => {
			vi.advanceTimersByTime(1);
			store.dispatch(setLevelName(name));
		},
		names: async () => (await library.list()).map((draft) => draft.name),
		idOf: async (name: string) => (await library.list()).find((draft) => draft.name === name)!.id,
	};
}

const autosave = () => vi.advanceTimersByTimeAsync(LEVEL_SAVE_DELAY_MS);

describe('keeping drafts', () => {
	test('a level only opened leaves no trace, and the first change keeps it', async () => {
		const { library, rename, names } = await start();
		library.openLevel(level('Opened'), null);
		await autosave();
		expect(await names()).toEqual([]);
		rename('Changed');
		expect(await names()).toEqual([]);
		await autosave();
		expect(await names()).toEqual(['Changed']);
	});

	test('opening another level keeps the one that was open, also right after a change', async () => {
		const { library, name, rename, names, idOf } = await start();
		rename('Mine');
		library.openLevel(level('Other'), null);
		rename('Other changed');
		await autosave();
		expect(await names()).toEqual(['Other changed', 'Mine']);
		await library.open(await idOf('Mine'));
		expect(name()).toBe('Mine');
	});

	test('undo doesn’t go back into another draft', async () => {
		const { library, store, rename } = await start();
		rename('Mine');
		library.create();
		expect(selectCanUndo(store.getState())).toBe(false);
	});

	test('the editor starts with the draft opened last', async () => {
		const first = await start();
		first.rename('A');
		first.library.create();
		first.rename('B');
		first.library.flush();
		await first.library.open(await first.idOf('A'));
		expect((await start()).name()).toBe('A');
	});

	test('a drag saves once, when it settles', async () => {
		const storage = createLocalDraftStorage();
		const save = vi.spyOn(storage, 'save');
		const { rename } = await start(storage);
		for (const name of ['a', 'ab', 'abc']) rename(name);
		await autosave();
		expect(save).toHaveBeenCalledOnce();
		expect(save.mock.calls[0]![1]!.name).toBe('abc');
	});

	test('what’s saved is always valid: no drawing in progress, and the default name for an emptied one', async () => {
		const { library, store, rename } = await start();
		library.create();
		rename('');
		store.dispatch(setTool(Tool.shape));
		store.dispatch(createEntityAt({ x: 0, y: 0 }));
		for (const [x, y] of [[120, 0], [120, 120]]) store.dispatch(placeVertexAt({ x: x!, y: y! }));
		await autosave();
		const saved = () => library.levelOf(library.current().id) as Promise<SerializedLevel>;
		expect(await saved()).toMatchObject({ name: 'My level', entities: [] });
		store.dispatch(finishDrawing());
		await autosave();
		expect((await saved()).entities).toHaveLength(1);
		expect(validateLevel(await saved())).toBe(0);
	});

	test('a save that fails is told to the user', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const error = vi.spyOn(editorToast, 'error').mockImplementation(() => 0);
		const { rename } = await start({ ...createLocalDraftStorage(), save: () => Promise.reject(new Error('full')) });
		rename('Lost');
		await autosave();
		expect(error).toHaveBeenCalledOnce();
	});
});

describe('the page closing before a draft is saved', () => {
	/** The writes never finish */
	const closing = (): DraftStorage => ({ ...createLocalDraftStorage(), save: () => new Promise(() => {}) });

	test('the last edits are there at the next start', async () => {
		const { rename, library } = await start(closing());
		rename('Last words');
		library.closing();
		const next = await start();
		expect(next.name()).toBe('Last words');
		expect(await next.names()).toEqual(['Last words']);
		expect(getStorage(unsavedDraftStorageKey)).toBeNull();
	});

	test('they don’t replace what another tab saved since', async () => {
		const before = await start(closing());
		before.rename('Older');
		before.library.closing();
		vi.advanceTimersByTime(1000);
		await createLocalDraftStorage().save({ ...before.library.current(), updatedAt: Date.now() }, level('Newer'));
		expect((await start()).name()).toBe('Newer');
	});
});

describe('the level saved before there were drafts', () => {
	test('becomes the first draft, once', async () => {
		setStorage(levelStorageKey, level('From before'));
		const { library, name, names } = await start();
		expect(name()).toBe('From before');
		expect(await names()).toEqual(['From before']);
		expect(getStorage(levelStorageKey)).toEqual(level('From before'));
		await library.remove(library.current().id);
		expect(await (await start()).names()).toEqual([]);
	});

	test('the default level isn’t one', async () => {
		setStorage(levelStorageKey, sampleLevel);
		expect(await (await start()).names()).toEqual([]);
	});

	test('one that can’t be read is offered for download, once (#45)', async () => {
		const confirm = vi.fn(() => false);
		vi.stubGlobal('window', { confirm, addEventListener() {} });
		vi.stubGlobal('document', { addEventListener() {} });
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		setStorage(levelStorageKey, { entities: 'not a list' });
		expect((await start()).name()).toBe(sampleLevel.name);
		await start();
		expect(confirm).toHaveBeenCalledOnce();
	});
});

test('a draft that can’t be read doesn’t stop the editor, and stays in the list', async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	vi.spyOn(editorToast, 'error').mockImplementation(() => 0);
	const draft = { id: 'bad', name: 'Bad', updatedAt: 1, origin: null, uploaded: false };
	await createLocalDraftStorage().save(draft, { entities: 'not a list' } as unknown as SerializedLevel);
	const { name, names } = await start();
	expect(name()).toBe(sampleLevel.name);
	expect(await names()).toEqual(['Bad']);
});

describe('levels from the host', () => {
	test('are centred on their first Hoppi', async () => {
		const { library, store } = await start();
		const hoppi = { type: 'player', params: { x: -300, y: 9_000, angle: 0, isStatic: false, magazine: ['bullet'] } };
		await library.openFromHost({ ...level('Host'), entities: [hoppi] }, null);
		expect(store.getState().editor.position).toEqual({ x: -300, y: 9_000 });
		await library.openFromHost(level('Empty'), null);
		expect(store.getState().editor.position).toEqual({ x: 400, y: 600 });
	});

	test('a changed draft of the same origin opens again, after a restart too', async () => {
		const first = await start();
		expect(await first.library.openFromHost(level('Noob'), 'campaign:noob')).toBe('opened');
		first.rename('Noob changed');
		first.library.create();
		const { library, name } = await start();
		expect(await library.openFromHost(level('Noob'), 'campaign:noob')).toBe('resumed');
		expect(name()).toBe('Noob changed');
		expect(library.hostDraft().origin).toBe('campaign:noob');
	});

	test('starting over keeps the changed draft', async () => {
		const { library, name, rename, names } = await start();
		await library.openFromHost(level('Noob'), 'campaign:noob');
		rename('Noob changed');
		library.openLevel(level('Noob'), 'campaign:noob');
		expect(name()).toBe('Noob');
		expect(await names()).toEqual(['Noob changed']);
	});

	test('another origin, or none, is another draft', async () => {
		const { library, rename, name } = await start();
		await library.openFromHost(level('One'), 'level:1');
		rename('One changed');
		expect(await library.openFromHost(level('Two'), 'level:2')).toBe('opened');
		expect(library.hostDraft().origin).toBe('level:2');
		expect(await library.openFromHost(level('Three'), null)).toBe('opened');
		expect(library.hostDraft().origin).toBeNull();
		expect(name()).toBe('Three');
	});

	test('an invalid one leaves what was open', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.spyOn(editorToast, 'error').mockImplementation(() => 0);
		const { library, rename, name } = await start();
		rename('Mine');
		expect(await library.openFromHost({ entities: 'no' }, 'level:1')).toBe('invalid');
		expect(name()).toBe('Mine');
		expect(library.hostDraft().origin).toBeNull();
	});
});

describe('after an upload', () => {
	test('the draft is of the uploaded level, which opens in it again while it isn’t changed', async () => {
		const { library, rename, name, names } = await start();
		rename('Mine');
		library.hostDraft().uploadedAs('level:1');
		expect(library.current()).toMatchObject({ origin: 'level:1', uploaded: true });
		const { id } = library.current();
		library.create();
		// changed from another device meanwhile
		expect(await library.openFromHost(level('Mine, newer'), 'level:1')).toBe('opened');
		expect(name()).toBe('Mine, newer');
		expect(library.current().id).toBe(id);
		expect(await names()).toEqual(['Mine, newer']);
	});

	test('changing it again makes it a draft to resume', async () => {
		const { library, rename, name } = await start();
		rename('Mine');
		library.hostDraft().uploadedAs('level:1');
		rename('Mine 2');
		expect(await library.openFromHost(level('Mine'), 'level:1')).toBe('resumed');
		expect(name()).toBe('Mine 2');
	});

	test('a change made while it was uploading isn’t uploaded', async () => {
		const { library, rename } = await start();
		rename('Mine');
		const given = library.hostDraft();
		rename('Mine 2');
		given.uploadedAs('level:1');
		expect(library.current()).toMatchObject({ name: 'Mine 2', origin: 'level:1', uploaded: false });
	});

	test('the draft that was given gets the origin, not the one opened since', async () => {
		const { library, rename } = await start();
		rename('Mine');
		const given = library.hostDraft();
		library.create();
		given.uploadedAs('level:1');
		await vi.advanceTimersByTimeAsync(0);
		expect(library.current().origin).toBeNull();
		expect(await library.list()).toMatchObject([{ name: 'Mine', origin: 'level:1' }]);
	});
});

describe('the list', () => {
	test('a duplicate has a name and no origin of its own', async () => {
		const { library, store, rename, names, idOf } = await start();
		await library.openFromHost(level('Noob'), 'level:1');
		rename('Mine');
		store.dispatch(addEntities([createDefaultEntity(AddType.normalBall, { x: 0, y: 0 }, 60)]));
		library.flush();
		await library.duplicate(library.current().id);
		await library.duplicate(await idOf('Mine (2)'));
		expect((await names()).sort()).toEqual(['Mine', 'Mine (2)', 'Mine (3)']);
		const copy = (await library.list()).find(({ name }) => name === 'Mine (2)')!;
		expect(copy.origin).toBeNull();
		expect(await library.levelOf(copy.id)).toMatchObject({ name: 'Mine (2)', entities: [{}] });
	});

	test('deleting the open draft opens the last changed one, or an empty level', async () => {
		const { library, name, rename, names } = await start();
		rename('A');
		library.create();
		rename('B');
		// not saved yet: it must not come back
		await library.remove(library.current().id);
		await autosave();
		expect(name()).toBe('A');
		expect(await names()).toEqual(['A']);
		await library.remove(library.current().id);
		expect(name()).toBe('My level');
		expect(await names()).toEqual([]);
	});
});
