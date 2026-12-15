import React, {
	useState,
	type ChangeEvent,
	type FocusEvent,
	type FunctionComponent,
	type InputHTMLAttributes,
	type PointerEvent,
} from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'max'> & {
	value: number;
	onChange?: (value: number) => void;
	onBlur?: (ev: FocusEvent<HTMLInputElement>) => void;
	onPointerUp?: (ev: PointerEvent<HTMLInputElement>) => void;
	min?: number;
	/** the slider's end never goes below this; it moves to twice the value after each change */
	maxClamp?: number;
};

const InfiniteRange: FunctionComponent<Props> = ({
	value,
	onChange,
	onBlur,
	onPointerUp,
	min = 0,
	maxClamp: maxClampProp = 100,
	...props
}) => {
	const maxClamp = Math.max(Number(min), maxClampProp);
	const [max, setMax] = useState(maxClamp);

	function clampedSetMax(max_: number) {
		setMax(Math.max(max_, maxClamp));
	}

	function onInnerChange(ev: ChangeEvent<HTMLInputElement>) {
		if (onChange) {
			onChange(ev.target.valueAsNumber);
		}
	}

	function onInnerBlur(ev: FocusEvent<HTMLInputElement>) {
		clampedSetMax(ev.target.valueAsNumber * 2);

		if (onBlur) {
			onBlur(ev);
		}
	}

	function onInnerPointerUp(ev: PointerEvent<HTMLInputElement>) {
		// we keep the value for our setTimeout
		const val = (ev.target as HTMLInputElement).valueAsNumber;

		// we wait for the next tick to let onChange happen first
		window.setTimeout(() => {
			clampedSetMax(val * 2);
		}, 0);

		if (onPointerUp) {
			onPointerUp(ev);
		}
	}

	return (
		<input
			{...props}
			type="range"
			value={value}
			min={min}
			max={max}
			onChange={onInnerChange}
			onBlur={onInnerBlur}
			onPointerUpCapture={onInnerPointerUp}
		/>
	);
};

export default InfiniteRange;
