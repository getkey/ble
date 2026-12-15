import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React, { type ReactElement, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { Provider } from 'react-redux';
import { render } from '@testing-library/react';

import { EditorReduxContext } from '../hooks/useEditorStore';
import { editorI18n } from '../i18n';
import { createEditorStore, type EditorStore } from '../store';
import { initLevelWasmSync } from '../utils/level';

let wasmReady = false;

/** Renders `ui` inside the editor's providers (English, a fresh non-persisting store with the sample level) */
export function renderInEditor(ui: ReactElement, store: EditorStore = createTestStore()) {
	// as a wrapper, so that rerender keeps the providers
	const wrapper = ({ children }: { children: ReactNode }) => (
		<I18nextProvider i18n={editorI18n}>
			<Provider context={EditorReduxContext} store={store}>
				{children}
			</Provider>
		</I18nextProvider>
	);
	return { ...render(ui, { wrapper }), store };
}

export function createTestStore(): EditorStore {
	if (!wasmReady) {
		initLevelWasmSync(readFileSync(resolve(__dirname, '../generated/level/level_bg.wasm')));
		wasmReady = true;
	}
	void editorI18n.changeLanguage('en');
	return createEditorStore({ persist: false });
}
