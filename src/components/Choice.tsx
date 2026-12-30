import React, { useId, type ComponentType, type ReactNode } from 'react';
import styled from '@emotion/styled';

import { controlCss, theme, visuallyHiddenCss } from './ui';

export type ChoiceOption<T extends string> = {
	value: T;
	/** read by screen readers, and the tooltip without a `title` */
	label: string;
	title?: string;
	content?: ReactNode;
};

type ItemProps = { title: string; children: ReactNode };

type Props<T extends string> = {
	label: string;
	options: ReadonlyArray<ChoiceOption<T>>;
	/** null: none of them (the selected things differ) */
	value: T | null;
	onChange: (value: T) => void;
	Group: ComponentType<{ role: 'radiogroup'; 'aria-label': string; children: ReactNode }>;
	Item: ComponentType<ItemProps>;
};

const Radio = styled.input`
	${visuallyHiddenCss}
`;

/** A choice's option: a label around its (hidden, focusable) radio */
export const Option = styled.label`
	${controlCss}
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;

	&:has(:focus-visible) {
		outline: 2px solid ${theme.accent};
		outline-offset: 2px;
	}
`;

/** One of several: a radio group (Tab reaches it, arrow keys change it), dressed by `Group` and `Item` */
function Choice<T extends string>({ label, options, value, onChange, Group, Item }: Props<T>) {
	const name = useId();
	return (
		<Group role="radiogroup" aria-label={label}>
			{options.map((option) => (
				<Item key={option.value} title={option.title ?? option.label}>
					<Radio
						type="radio"
						name={name}
						value={option.value}
						checked={option.value === value}
						aria-label={option.label}
						onChange={() => onChange(option.value)}
					/>
					{option.content ?? option.label}
				</Item>
			))}
		</Group>
	);
}

export default Choice;

/** Two or three words side by side: Fixed | Loose */
export const SegmentGroup = styled.div`
	flex: none;
	display: flex;
	gap: 2px;
	border-radius: 4px;
	box-shadow: inset 0 0 0 2px ${theme.primary};
`;

export const SegmentItem = styled(Option)`
	min-width: 36px;
	height: var(--ble-control);
	padding: 0 9px;
	gap: 6px;
	border-radius: 4px;
	color: ${theme.primary};
	white-space: nowrap;

	&:has(:checked) {
		background: ${theme.primary};
		color: ${theme.onPrimary};
		font-weight: 600;
	}
`;
