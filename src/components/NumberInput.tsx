import React, {
	useState,
	type ChangeEvent,
	type FocusEvent,
	type FunctionComponent,
	type InputHTMLAttributes,
} from 'react';

import { isMultiple } from '../utils/math';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'min' | 'max' | 'step'> & {
	value: number;
	onChange?: (value: number) => void;
	onBlur?: (ev: FocusEvent<HTMLInputElement>) => void;
	min?: number;
	max?: number;
	step?: number;
};

function isValid(val: number, { min, max, step }: { min?: number; max?: number; step?: number }) {
	return (
		!isNaN(val) &&
		(min === undefined || val >= min) &&
		(max === undefined || val <= max) &&
		(step === undefined || isMultiple(val, step))
	);
}

/**
 * A number input that can hold text that isn't a valid value while it's typed ('', '-', '12e'): only valid values
 * reach `onChange`, and leaving the field puts back the current value.
 */
const NumberInput: FunctionComponent<Props> = ({ value, onChange, onBlur, min, max, step, ...props }) => {
	const [text, setText] = useState(() => value.toString());
	// the value the text was last made to match: when `value` changes from elsewhere (a slider, undo), the text follows
	const [shownValue, setShownValue] = useState(value);
	if (value !== shownValue) {
		setShownValue(value);
		// unless the text already means it ('1.50' while typing 1.5)
		if (Number(text) !== value) setText(value.toString());
	}

	function onInnerChange(ev: ChangeEvent<HTMLInputElement>): void {
		setText(ev.target.value);
		const typed = ev.target.valueAsNumber;
		// reported from the event, not from an effect: an effect reporting its copy of the value could send back an
		// older one while the value is changing quickly (dragging the slider beside it), and the two would then
		// undo each other forever
		if (isValid(typed, { min, max, step }) && typed !== value) {
			setShownValue(typed);
			onChange?.(typed);
		}
	}

	function onInnerBlur(ev: FocusEvent<HTMLInputElement>): void {
		setText(value.toString());
		onBlur?.(ev);
	}

	return (
		<input
			{...props}
			min={min}
			max={max}
			step={step}
			type="number"
			value={text}
			onChange={onInnerChange}
			onBlur={onInnerBlur}
		/>
	);
};

export default NumberInput;
