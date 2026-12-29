import React, { type ChangeEvent, type FunctionComponent } from 'react';
import styled from '@emotion/styled';

import { useUndoGroupHandlers } from '../hooks/useUndoGroupHandlers';
import InfiniteRange from './InfiniteRange';
import NumberInput from './NumberInput';
import { FieldRow, fieldCss } from './ui';

const Container = styled.div`
	display: flex;
	flex-direction: column;

	input[type=range] {
		width: 100%;
		height: calc(var(--ble-control) - 10px);
		margin: 0;
	}
`;
const Field = styled(NumberInput)`
	${fieldCss}
`;

type Props = {
	label: string;
	value: number;
	onChange: (value: number) => void;
	min: number;
	/** without one, the slider's end grows with the value (InfiniteRange) */
	max?: number;
	step: number;
	/** the number field's width, in ex */
	inputWidth?: number;
};

/** A labelled number field and a slider for the same value; changes made while either has the focus are one undo step */
const NumberWithSlider: FunctionComponent<Props> = ({ label, value, onChange, min, max, step, inputWidth = 9 }) => {
	const undoGroup = useUndoGroupHandlers();

	return (
		<Container>
			<FieldRow>
				{label}
				<Field
					style={{ width: `${inputWidth}ex` }}
					value={value}
					min={min}
					max={max}
					step={step}
					onChange={onChange}
					{...undoGroup}
				/>
			</FieldRow>
			{max === undefined
				? <InfiniteRange aria-label={label} value={value} min={min} step={step} onChange={onChange} {...undoGroup} />
				: (
					<input
						type="range"
						aria-label={label}
						min={min}
						max={max}
						step={step}
						value={value}
						onChange={(ev: ChangeEvent<HTMLInputElement>) => onChange(ev.target.valueAsNumber)}
						{...undoGroup}
					/>
				)}
		</Container>
	);
};

export default NumberWithSlider;
