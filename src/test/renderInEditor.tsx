import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React, { type ReactElement, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { Provider } from 'react-redux';
import { render } from '@testing-library/react';

import { createDraftLibrary, type DraftLibrary } from '../drafts/library';
import { createLocalDraftStorage } from '../drafts/storage';
import { DraftLibraryContext } from '../hooks/useDrafts';
import { EditorReduxContext } from '../hooks/useEditorStore';
import { EditorHostContext, type EditorHostCallbacks } from '../hooks/useHost';
import { LayoutContext, type LayoutKind } from '../hooks/useLayout';
import { editorI18n } from '../i18n';
import { createEditorStore, type EditorStore } from '../store';
import type { EditorEntity } from '../store/types';
import { initLevelWasmSync } from '../utils/level';

let wasmReady = false;

/** Renders `ui` inside the editor's providers (English, a fresh store with the sample level) */
export function renderInEditor(
	ui: ReactElement,
	store: EditorStore = createTestStore(),
	{ layout = 'desktop', host = {}, library = createDraftLibrary(createLocalDraftStorage(), store) }:
	{ layout?: LayoutKind; host?: EditorHostCallbacks; library?: DraftLibrary } = {},
) {
	// as a wrapper, so that rerender keeps the providers
	const wrapper = ({ children }: { children: ReactNode }) => (
		<I18nextProvider i18n={editorI18n}>
			<Provider context={EditorReduxContext} store={store}>
				<EditorHostContext.Provider value={host}>
					<LayoutContext.Provider value={{ layout, touch: layout !== 'desktop' }}>
						<DraftLibraryContext.Provider value={library}>{children}</DraftLibraryContext.Provider>
					</LayoutContext.Provider>
				</EditorHostContext.Provider>
			</Provider>
		</I18nextProvider>
	);
	return { ...render(ui, { wrapper }), store, library };
}

export function createTestStore(entities?: EditorEntity[]): EditorStore {
	if (!wasmReady) {
		initLevelWasmSync(readFileSync(resolve(__dirname, '../generated/level/level_bg.wasm')));
		wasmReady = true;
	}
	void editorI18n.changeLanguage('en');
	return createEditorStore({ initialLevel: entities && { name: 'test', timings: [0, 0], entities } });
}
