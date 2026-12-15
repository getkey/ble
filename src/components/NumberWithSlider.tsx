import React, { type ChangeEvent, type FunctionComponent } from 'react';
import styled from '@emotion/styled';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';

import { useUndoGroupHandlers } from '../hooks/useUndoGroupHandlers';
import InfiniteRange from './InfiniteRange';
import NumberInput from './NumberInput';

const Container = styled.div`
	display: flex;
	flex-direction: column;
`;

type Props = {
	icon: IconDefinition;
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
const NumberWithSlider: FunctionComponent<Props> = ({ icon, label, value, onChange, min, max, step, inputWidth = 6 }) => {
	const undoGroup = useUndoGroupHandlers();

	return (
		<Container>
			<label>
				<FontAwesomeIcon icon={icon} />
				&#32;
				{label}
				&#32;
				<NumberInput
					style={{ width: `${inputWidth}ex` }}
					value={value}
					min={min}
					max={max}
					step={step}
					onChange={onChange}
					{...undoGroup}
				/>
			</label>
			{max === undefined
				? <InfiniteRange value={value} min={min} step={step} onChange={onChange} {...undoGroup} />
				: (
					<input
						type="range"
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
