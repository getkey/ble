import { expect, test } from 'vitest';

import { layoutFor } from './useLayout';

test('the layout follows the room there is', () => {
	expect(layoutFor(960, 560)).toBe('desktop');
	expect(layoutFor(959, 560)).toBe('upright');
	expect(layoutFor(960, 559)).toBe('sideways');
	expect(layoutFor(390, 844)).toBe('upright');
	expect(layoutFor(844, 390)).toBe('sideways');
	expect(layoutFor(667, 375)).toBe('sideways');
});
