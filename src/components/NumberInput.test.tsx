// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

import NumberInput from './NumberInput';

afterEach(cleanup);

test('reports valid typed values, ignores the rest, and puts the value back on blur', () => {
	const onChange = vi.fn();
	render(<NumberInput aria-label="n" value={5} min={1} max={10} step={1} onChange={onChange} />);
	const input = screen.getByLabelText<HTMLInputElement>('n');

	fireEvent.change(input, { target: { value: '7' } });
	expect(onChange).toHaveBeenLastCalledWith(7);

	onChange.mockClear();
	for (const invalid of ['', '11', '0', '2.5']) fireEvent.change(input, { target: { value: invalid } });
	expect(onChange).not.toHaveBeenCalled();
	expect(input.value).toBe('2.5');

	fireEvent.blur(input);
	// the parent kept 5 (it ignored onChange)
	expect(input.value).toBe('5');
});

test('follows the value when it changes from elsewhere, without reporting it back', () => {
	const onChange = vi.fn();
	const { rerender } = render(<NumberInput aria-label="n" value={5} onChange={onChange} />);
	for (let value = 6; value < 60; value += 1) rerender(<NumberInput aria-label="n" value={value} onChange={onChange} />);
	expect(screen.getByLabelText<HTMLInputElement>('n').value).toBe('59');
	expect(onChange).not.toHaveBeenCalled();
});

// The old version reported its own copy of the value from an effect; in a browser, a slider changing the value
// faster than effects ran made it send back older values forever (the editor went blank). Testing Library flushes
// effects after every event, so that race can't happen here: this checks the property that rules it out.
test('a slider beside it changing the value only ever reports what the slider sent', () => {
	const reported: number[] = [];
	function Field() {
		const [value, setValue] = useState(30);
		const onChange = (next: number) => {
			reported.push(next);
			setValue(next);
		};
		return (
			<>
				<NumberInput aria-label="n" value={value} min={1} step={1} onChange={onChange} />
				<input aria-label="slider" type="range" min={1} max={100} value={value} onChange={(ev) => onChange(ev.target.valueAsNumber)} />
			</>
		);
	}
	render(<Field />);
	const slider = screen.getByLabelText('slider');
	for (let value = 29; value >= 1; value -= 1) fireEvent.change(slider, { target: { value: String(value) } });
	expect(screen.getByLabelText<HTMLInputElement>('n').value).toBe('1');
	// only what the slider sent: the field never sent an older value back
	expect(reported).toEqual(Array.from({ length: 29 }, (_, i) => 29 - i));
});
