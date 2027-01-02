/** The level drafts: saves the open one as it's edited, and opens the others in the editor's store */

import { nanoid } from 'nanoid';

import {
	currentDraftStorageKey,
	DEFAULT_LEVEL_NAME,
	levelStorageKey,
	levelTakenOverStorageKey,
	unsavedDraftStorageKey,
} from '../config';
import { editorI18n } from '../i18n';
import sampleLevel from '../sampleLevel.json';
import { setPosition } from '../store/editorSlice';
import { viewCenterFor } from '../store/geometry';
import { createEditorStore, loadGridCellSizeFromStorage, selectLevel, type EditorStore } from '../store/index';
import { loadLevel } from '../store/levelSlice';
import type { LevelState } from '../store/types';
import type { SerializedLevel } from '../types/snapshot';
import { downloadBlob } from '../utils/download';
import { exportValidLevel, parseLevel } from '../utils/snapshot';
import { getStorage, removeStorage, setStorage } from '../utils/storage';
import { editorToast } from '../utils/toast';
import { openDraftStorage, type DraftStorage, type LevelDraft } from './storage';

/** How long autosave waits after a level change, so a drag or typing doesn't save on every frame */
export const LEVEL_SAVE_DELAY_MS = 300;

/** What the host gets with a level: where it's from, and how to say that it was uploaded */
export type HostDraft = {
	/** `initialLevelOrigin` as it was given when the draft was opened, or what it was last uploaded as; null: a new level */
	origin: string | null;
	/** The level given was uploaded: `origin` is the draft's from now on */
	uploadedAs: (origin: string) => void;
};

type Unsaved = { draft: LevelDraft; level: SerializedLevel };

const errorText = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** "Name" gives "Name (2)", which gives "Name (3)" */
function copyName(name: string): string {
	const [, base = name, count] = /^(.*) \((\d{1,4})\)$/.exec(name) ?? [];
	return `${base} (${count === undefined ? 2 : Number(count) + 1})`;
}

/** The level saved before the editor had drafts. It stays where it is, for an older editor to find. */
function levelBeforeDrafts(): SerializedLevel | null {
	if (getFlag(levelTakenOverStorageKey)) return null;
	setStorage(levelTakenOverStorageKey, true);
	let stored: unknown = null;
	try {
		stored = getStorage(levelStorageKey);
		if (stored === null || JSON.stringify(stored) === JSON.stringify(sampleLevel)) return null;
		return exportValidLevel(parseLevel(stored));
	} catch (err) {
		console.warn('The saved level is invalid', err);
		if (stored === null) {
			alert(editorI18n.t('alert_invalid_level', { error: errorText(err) }));
		} else if (window.confirm(editorI18n.t('confirm_corrupted_level'))) {
			downloadBlob(new Blob([JSON.stringify(stored)], { type: 'application/json; charset=utf-8' }), 'invalid-level.json');
		}
		return null;
	}
}

/** A broken value must not stop the editor from starting */
function getFlag(key: string): unknown {
	try {
		return getStorage(key);
	} catch {
		return null;
	}
}

const newDraft = (origin: string | null = null): LevelDraft =>
	({ id: nanoid(), name: '', updatedAt: 0, origin, uploaded: false });

export function createDraftLibrary(storage: DraftStorage, store: EditorStore) {
	const level = (): LevelState => selectLevel(store.getState());

	/** the open draft; kept only once it was changed: a level that's just opened leaves no trace */
	let current = newDraft();
	let kept = false;
	/** the level as it was last saved or opened */
	let lastLevel = level();
	let saveTimer: ReturnType<typeof setTimeout> | null = null;
	/** saved, but maybe not written yet: what's lost if the page closes now */
	let writing: Unsaved | null = null;

	const listeners = new Set<() => void>();
	const changed = (): void => listeners.forEach((listener) => listener());

	async function write(draft: LevelDraft, saved?: SerializedLevel): Promise<void> {
		const unsaved = saved ? { draft, level: saved } : null;
		if (unsaved) writing = unsaved;
		try {
			await storage.save(draft, saved);
			if (unsaved && writing === unsaved) {
				writing = null;
				removeStorage(unsavedDraftStorageKey);
			}
		} catch (err) {
			console.error(err);
			editorToast.error(editorI18n.t('toast_draft_not_saved', { error: errorText(err) }));
		}
		changed();
	}

	/** Saves the changes autosave was still waiting with */
	function flush(): void {
		if (saveTimer !== null) clearTimeout(saveTimer);
		saveTimer = null;
		if (level() === lastLevel) return;
		lastLevel = level();
		let saved: SerializedLevel;
		try {
			// only ever keep a valid level: if something in it is still invalid, the last valid save stays
			saved = exportValidLevel(lastLevel);
		} catch (err) {
			console.warn('Not saving an invalid level', err);
			return;
		}
		current = { ...current, name: saved.name, updatedAt: Date.now(), uploaded: false };
		kept = true;
		setStorage(currentDraftStorageKey, current.id);
		void write(current, saved);
	}

	/** Puts a level in the editor, as `draft` */
	function show(draft: LevelDraft, isKept: boolean, opened: LevelState): void {
		flush();
		current = { ...draft, name: opened.name };
		kept = isKept;
		store.dispatch(loadLevel(opened));
		store.dispatch(setPosition(viewCenterFor(opened.entities)));
		lastLevel = level();
		if (saveTimer !== null) clearTimeout(saveTimer);
		saveTimer = null;
		if (kept) setStorage(currentDraftStorageKey, current.id);
		changed();
	}

	/** Opens a level as a draft of its own; false (after telling the user why) if it's invalid */
	function openLevel(raw: unknown, origin: string | null): boolean {
		try {
			show(newDraft(origin), false, parseLevel(raw));
			return true;
		} catch (err) {
			console.error(err);
			editorToast.error(editorI18n.t('alert_invalid_level', { error: errorText(err) }));
			return false;
		}
	}

	async function open(id: string): Promise<boolean> {
		flush();
		if (id === current.id) return true;
		try {
			const draft = (await storage.list()).find((one) => one.id === id);
			if (!draft) return false;
			show(draft, true, parseLevel(await storage.load(id)));
			return true;
		} catch (err) {
			console.error(err);
			editorToast.error(editorI18n.t('alert_invalid_level', { error: errorText(err) }));
			return false;
		}
	}

	const emptyLevel = { formatVersion: 0, name: DEFAULT_LEVEL_NAME, timings: [0, 0], entities: [] };

	const library = {
		/** the open draft */
		current: (): LevelDraft => current,
		/** called when the open draft or the list changes */
		subscribe(listener: () => void): () => void {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		/** the drafts kept, the last changed first */
		list: (): Promise<LevelDraft[]> => storage.list(),
		levelOf: (id: string): Promise<unknown> => storage.load(id),
		flush,
		open,
		openLevel,

		/** Opens the host's level, or the draft already made from it if it holds changes that aren't uploaded */
		async openFromHost(raw: unknown, origin: string | null): Promise<'opened' | 'resumed' | 'invalid'> {
			flush();
			const draft = origin === null ? undefined : (await storage.list()).find((one) => one.origin === origin);
			if (draft && !draft.uploaded && await open(draft.id)) return 'resumed';
			if (!draft?.uploaded) return openLevel(raw, origin) ? 'opened' : 'invalid';
			// uploaded as it is: the host's may be newer (changed on another device), and takes its place
			try {
				const opened = parseLevel(raw);
				show(draft, true, opened);
				await write(current, exportValidLevel(opened));
				return 'opened';
			} catch (err) {
				console.error(err);
				editorToast.error(editorI18n.t('alert_invalid_level', { error: errorText(err) }));
				return 'invalid';
			}
		},

		/** A new, empty level */
		create(): void {
			openLevel(emptyLevel, null);
		},

		/** A copy is a new level: uploading it doesn't replace the one it was copied from */
		async duplicate(id: string): Promise<void> {
			flush();
			const draft = (await storage.list()).find((one) => one.id === id);
			const saved = await storage.load(id) as SerializedLevel | undefined;
			if (!draft || !saved) return;
			const name = copyName(draft.name);
			await write({ ...newDraft(), name, updatedAt: Date.now() }, { ...saved, name });
		},

		async remove(id: string): Promise<void> {
			if (id === current.id) {
				// what's open goes with it: nothing of it must be saved any more
				lastLevel = level();
				flush();
			}
			await storage.remove(id);
			if (id === current.id) {
				const [next] = await storage.list();
				if (!next || !await open(next.id)) library.create();
			}
			changed();
		},

		/** For the host, with the open level */
		hostDraft(): HostDraft {
			flush();
			const { id, origin } = current;
			const given = level();
			return {
				origin,
				uploadedAs(uploadedOrigin) {
					// the user may have gone on editing, or opened another draft, while it was uploading
					if (current.id === id) {
						flush();
						current = { ...current, origin: uploadedOrigin, uploaded: level() === given };
						if (kept) void write(current);
						changed();
						return;
					}
					void storage.list().then((drafts) => {
						const draft = drafts.find((one) => one.id === id);
						return draft && write({ ...draft, origin: uploadedOrigin });
					});
				},
			};
		},

		/** The page may close: IndexedDB may not finish in time, localStorage does */
		closing(): void {
			flush();
			if (writing) setStorage(unsavedDraftStorageKey, writing);
		},
	};

	store.subscribe(() => {
		if (saveTimer === null && level() !== lastLevel) saveTimer = setTimeout(flush, LEVEL_SAVE_DELAY_MS);
	});

	return library;
}

export type DraftLibrary = ReturnType<typeof createDraftLibrary>;

/** The library with what earlier pages saved: the draft opened last is open */
export async function openDraftLibrary(storage: DraftStorage, store: EditorStore): Promise<DraftLibrary> {
	// what the last page couldn't finish saving, unless another one saved it later
	const unsaved = getFlag(unsavedDraftStorageKey) as Unsaved | null;
	if (unsaved?.draft) {
		const { id, updatedAt } = unsaved.draft;
		const saved = (await storage.list()).find((draft) => draft.id === id);
		if (!saved || saved.updatedAt < updatedAt) await storage.save(unsaved.draft, unsaved.level);
		removeStorage(unsavedDraftStorageKey);
	}
	const before = levelBeforeDrafts();
	if (before) await storage.save({ ...newDraft(), name: before.name, updatedAt: Date.now() }, before);

	const library = createDraftLibrary(storage, store);
	const drafts = await storage.list();
	const last = drafts.find(({ id }) => id === getFlag(currentDraftStorageKey)) ?? drafts[0];
	// one that can't be read stays in the list, and the editor starts with the default level
	if (last) await library.open(last.id);

	if (typeof window !== 'undefined') {
		window.addEventListener('pagehide', library.closing);
		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState === 'hidden') library.closing();
		});
	}
	return library;
}

let editor: Promise<{ store: EditorStore; library: DraftLibrary }> | undefined;

/** The editor's state, which outlives the component (Editor <-> Play switches). Needs initLevelWasm first. */
export function getEditor(): Promise<{ store: EditorStore; library: DraftLibrary }> {
	editor ??= (async () => {
		const store = createEditorStore({ gridCellSize: loadGridCellSizeFromStorage(), saveGridSize: true });
		return { store, library: await openDraftLibrary(await openDraftStorage(), store) };
	})();
	return editor;
}
