// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

import { selectLevel } from '../store/index';
import { renderInEditor } from '../test/renderInEditor';
import { useInitialLevel } from './useInitialLevel';

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

const level = { name: 'Noob', timings: [0, 0], entities: [], formatVersion: 0 };

function Host({ levelKey, onInitialLevel }: { levelKey: string; onInitialLevel: (key: string, opened: boolean) => void }) {
	useInitialLevel(level, levelKey, onInitialLevel);
	return null;
}

describe('the level the host opens the editor with', () => {
	test.each([
		['replaces what was there, and the host is told', true],
		['is left out if the user keeps what was there, and the host is told', false],
	])('%s', (_, answer) => {
		vi.spyOn(window, 'confirm').mockReturnValue(answer);
		const onInitialLevel = vi.fn();
		const { store } = renderInEditor(<Host levelKey={`noob#${String(answer)}`} onInitialLevel={onInitialLevel} />);
		expect(onInitialLevel.mock.calls).toEqual([[`noob#${String(answer)}`, answer]]);
		expect(selectLevel(store.getState()).name === 'Noob').toBe(answer);
	});

	test('is offered once per key', () => {
		const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
		const onInitialLevel = vi.fn();
		renderInEditor(<Host levelKey="noob#again" onInitialLevel={onInitialLevel} />);
		cleanup();
		renderInEditor(<Host levelKey="noob#again" onInitialLevel={onInitialLevel} />);
		expect(confirm).toHaveBeenCalledOnce();
		expect(onInitialLevel).toHaveBeenCalledOnce();
	});
});
