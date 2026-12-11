import React from 'react';
import { expect, test, vi } from 'vitest';
import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import { renderToString } from 'react-dom/server';

import { EditorReduxContext } from '../hooks/useEditorStore';
import ZoomButtons from './ZoomButtons';

// The zoom buttons pull in the level wasm module, which is only built by `npm run build:wasm`.
// It is not used by these buttons, so stub it.
vi.mock('../generated/level/level', () => ({
	default: async (): Promise<void> => {},
	initSync: (): void => {},
	validateLevel: (): string => '',
	validatePrefab: (): string => '',
	polygonIsSimple: (): boolean => true,
	polygonArea: (): number => 0,
	canBeDecomposed: (): boolean => true,
}));

test('zoom buttons container disallows text selection', () => {
	const cache = createCache({ key: 'zoom-buttons-test' });
	const store = {
		dispatch: (): void => {},
		getState: (): unknown => ({}),
		subscribe: (): (() => void) => () => {},
	};
	const html = renderToString(
		<CacheProvider value={cache}>
			<EditorReduxContext.Provider value={{ store } as never}>
				<ZoomButtons />
			</EditorReduxContext.Provider>
		</CacheProvider>,
	);
	// The container is the first div; its generated class must carry user-select:none
	// in its own style rule (not just anywhere in the markup).
	const containerClass = /<div class="([^"]+)"/.exec(html)?.[1];
	expect(containerClass).toBeDefined();
	const rule = new RegExp(`\\.${containerClass}\\{([^}]*)\\}`).exec(html)?.[1] ?? '';
	expect(rule).toMatch(/(^|;)user-select:none(;|$)/);
});
