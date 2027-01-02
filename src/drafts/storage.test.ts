import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { setStorage } from '../utils/storage';
import { createLocalDraftStorage, openDraftStorage, type LevelDraft } from './storage';

const draft = (id: string, updatedAt: number): LevelDraft => ({ id, name: id, updatedAt, origin: null, uploaded: false });
const level = (name: string) => ({ formatVersion: 0, name, timings: [0, 0] as [number, number], entities: [] });

beforeEach(() => {
	vi.stubGlobal('indexedDB', new IDBFactory());
	setStorage('drafts', {});
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe.each([
	['IndexedDB', openDraftStorage],
	['localStorage', async () => createLocalDraftStorage()],
])('drafts kept in %s', (_, open) => {
	test('are listed last changed first, loaded and removed', async () => {
		const storage = await open();
		await storage.save(draft('old', 1), level('old'));
		await storage.save(draft('new', 3), level('new'));
		await storage.save(draft('middle', 2), level('middle'));
		expect((await storage.list()).map(({ id }) => id)).toEqual(['new', 'middle', 'old']);
		expect(await storage.load('old')).toEqual(level('old'));
		await storage.remove('old');
		expect((await storage.list()).map(({ id }) => id)).toEqual(['new', 'middle']);
		expect(await storage.load('old')).toBeUndefined();
	});

	test('keep their level when only what is known about them changes', async () => {
		const storage = await open();
		await storage.save(draft('a', 1), level('a'));
		await storage.save({ ...draft('a', 1), origin: 'level:1' });
		expect(await storage.list()).toEqual([{ ...draft('a', 1), origin: 'level:1' }]);
		expect(await storage.load('a')).toEqual(level('a'));
	});

	test('are still there the next time', async () => {
		await (await open()).save(draft('a', 1), level('a'));
		expect(await (await open()).load('a')).toEqual(level('a'));
	});
});

test('a browser that refuses IndexedDB keeps them in localStorage', async () => {
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	vi.stubGlobal('indexedDB', { open() { throw new DOMException('refused', 'SecurityError'); } });
	await (await openDraftStorage()).save(draft('a', 1), level('a'));
	expect(await createLocalDraftStorage().load('a')).toEqual(level('a'));
});
