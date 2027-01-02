/** Where the level drafts are kept: IndexedDB (localStorage is too small for several levels), or localStorage without it */

import type { SerializedLevel } from '../types/snapshot';
import { getStorage, setStorage } from '../utils/storage';

/** A level being worked on, without the level itself */
export type LevelDraft = {
	id: string;
	name: string;
	/** when the level last changed (ms) */
	updatedAt: number;
	/** what the host opened it from, or uploaded it as: a string of its own, compared but never read. null: a new level */
	origin: string | null;
	/** not changed since it was uploaded as its origin */
	uploaded: boolean;
};

export type DraftStorage = {
	/** the last changed first */
	list(): Promise<LevelDraft[]>;
	/** the draft's level as it was saved, undefined if there's no such draft */
	load(id: string): Promise<unknown>;
	/** without a level, only what's known about the draft changes */
	save(draft: LevelDraft, level?: SerializedLevel): Promise<void>;
	remove(id: string): Promise<void>;
};

const newestFirst = (drafts: LevelDraft[]): LevelDraft[] => drafts.sort((a, b) => b.updatedAt - a.updatedAt);

const DB_NAME = 'ble';
// apart, so that listing the drafts doesn't read their levels
const DRAFTS = 'drafts';
const LEVELS = 'levels';

function done(transaction: IDBTransaction): Promise<void> {
	return new Promise((resolve, reject) => {
		transaction.oncomplete = () => resolve();
		transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
	});
}

function resultOf<T>(request: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
	});
}

async function openIndexedDb(): Promise<DraftStorage> {
	const opening = indexedDB.open(DB_NAME, 1);
	opening.onupgradeneeded = () => {
		opening.result.createObjectStore(DRAFTS, { keyPath: 'id' });
		opening.result.createObjectStore(LEVELS);
	};
	const db = await resultOf(opening);
	// a newer version of the editor, in another tab, must be able to upgrade it
	db.onversionchange = () => db.close();

	return {
		async list() {
			return newestFirst(await resultOf(db.transaction(DRAFTS).objectStore(DRAFTS).getAll() as IDBRequest<LevelDraft[]>));
		},
		load: (id) => resultOf(db.transaction(LEVELS).objectStore(LEVELS).get(id) as IDBRequest<unknown>),
		save(draft, level) {
			const transaction = db.transaction([DRAFTS, LEVELS], 'readwrite');
			transaction.objectStore(DRAFTS).put(draft);
			if (level) transaction.objectStore(LEVELS).put(level, draft.id);
			return done(transaction);
		},
		remove(id) {
			const transaction = db.transaction([DRAFTS, LEVELS], 'readwrite');
			transaction.objectStore(DRAFTS).delete(id);
			transaction.objectStore(LEVELS).delete(id);
			return done(transaction);
		},
	};
}

const LOCAL_KEY = 'drafts';

/** All drafts in one localStorage value (in memory if that is refused too) */
export function createLocalDraftStorage(): DraftStorage {
	type Saved = Record<string, { draft: LevelDraft; level: SerializedLevel | undefined }>;
	const read = (): Saved => (getStorage(LOCAL_KEY) as Saved | null) ?? {};
	return {
		list: async () => newestFirst(Object.values(read()).map(({ draft }) => draft)),
		load: async (id) => read()[id]?.level,
		async save(draft, level) {
			const saved = read();
			setStorage(LOCAL_KEY, { ...saved, [draft.id]: { draft, level: level ?? saved[draft.id]?.level } });
		},
		async remove(id) {
			const { [id]: _, ...rest } = read();
			setStorage(LOCAL_KEY, rest);
		},
	};
}

/** IndexedDB is refused in some private windows and frames */
export async function openDraftStorage(): Promise<DraftStorage> {
	try {
		const storage = await openIndexedDb();
		// a damaged database opens, then fails
		await storage.list();
		return storage;
	} catch (err) {
		console.warn('IndexedDB is not available: keeping the drafts in localStorage', err);
		return createLocalDraftStorage();
	}
}
