import { expect, test } from 'vitest';
import { absMin } from './math';

test('absMin', () => {
	expect(absMin(1, 2, 3)).toBe(1);
	expect(absMin(0)).toBe(0);
	expect(absMin(3)).toBe(3);
	expect(() => absMin()).toThrowError('At least 1 number expected');
	expect(absMin(-13)).toBe(-13);
	expect(absMin(-13, 1)).toBe(1);
});
