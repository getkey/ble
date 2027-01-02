import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';

import type { DraftLibrary } from '../drafts/library';
import type { LevelDraft } from '../drafts/storage';

export const DraftLibraryContext = createContext<DraftLibrary | null>(null);

export function useDraftLibrary(): DraftLibrary {
	const library = useContext(DraftLibraryContext);
	if (!library) throw new Error('No DraftLibraryContext');
	return library;
}

/** The drafts kept, the last changed first (null until they're read), and the open one */
export function useDrafts(): { drafts: LevelDraft[] | null; current: LevelDraft } {
	const library = useDraftLibrary();
	const current = useSyncExternalStore(library.subscribe, library.current);
	const [drafts, setDrafts] = useState<LevelDraft[] | null>(null);
	useEffect(() => {
		let active = true;
		const read = (): void => {
			library.list().then((list) => {
				if (active) setDrafts(list);
			}, (err: unknown) => console.error(err));
		};
		library.flush();
		read();
		const unsubscribe = library.subscribe(read);
		return () => {
			active = false;
			unsubscribe();
		};
	}, [library]);
	return { drafts, current };
}
