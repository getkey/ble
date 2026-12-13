import { beforeEach, expect, test, vi } from 'vitest';

import { levelStorageKey } from '../config';
import { getStorage } from '../utils/storage';
import { createEditorStore } from './index';
import { setLevelName } from './levelSlice';

// the wasm validator isn't needed here: the test only checks what the store persists
vi.mock('../utils/level', () => ({
	MAX_TIMING: Number.MAX_SAFE_INTEGER,
	clampTiming: (ms: number) => ms,
	withClampedTimings: <T>(level: T) => level,
	polygonArea: () => 0,
	polygonIsSimple: () => true,
	canBeDecomposed: () => true,
	validateLevel: vi.fn(),
}));

const { validateLevel } = await import('../utils/level');

beforeEach(() => {
	vi.mocked(validateLevel).mockReset();
	vi.mocked(validateLevel).mockImplementation((level) => {
		if ((level as { name: string }).name === 'BROKEN') {
			throw new Error('entities/0: invalid entity');
		}
		return 0;
	});
});

test('an invalid level is not written to storage, so the last valid one survives a refresh', () => {
	const store = createEditorStore({ persist: true });

	store.dispatch(setLevelName('VALID'));
	expect((getStorage(levelStorageKey) as { name: string }).name).toBe('VALID');

	store.dispatch(setLevelName('BROKEN'));
	expect(
		(getStorage(levelStorageKey) as { name: string }).name,
		'invalid level must not be persisted',
	).toBe('VALID');
});
