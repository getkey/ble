import React, { useEffect, useState, type ChangeEvent, type FocusEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { useUndoGroupHandlers } from '../hooks/useUndoGroupHandlers';
import { setDoorDestination } from '../store/levelSlice';
import { doorDestinationRegex } from '../store/types';
import { FieldRow, fieldCss } from './ui';

const Row = styled(FieldRow)`
	flex: 1 1 auto;
	gap: 8px;
	white-space: nowrap;
`;
const Input = styled.input`
	${fieldCss}
	flex: 1 1 220px;
	min-width: 100px;
`;

type Props = {
	entityId: string;
	destination?: string;
};

const DestinationParam: FunctionComponent<Props> = ({ entityId, destination: propDestination }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();
	const [destination, setDestination] = useState(propDestination);

	useEffect(() => {
		setDestination(propDestination);
	}, [propDestination]);

	const onChange = (ev: ChangeEvent<HTMLInputElement>): void => {
		setDestination(ev.target.value);
		// we must cancel the potential previous invalid state
		// https://developer.mozilla.org/en-US/docs/Web/API/HTMLObjectElement/setCustomValidity
		ev.target.setCustomValidity('');

		const valid = ev.target.checkValidity();

		if (valid) {
			const value = ev.target.value === '' ? undefined : ev.target.value;
			dispatch(setDoorDestination({ id: entityId, destination: value }));
		}
	};

	// typing the destination is one undo step, like the other fields
	const undoGroup = useUndoGroupHandlers();
	const onFocus = undoGroup.onFocus;

	const onBlur = (ev: FocusEvent<HTMLInputElement>): void => {
		undoGroup.onBlur();
		const valid = ev.target.checkValidity();
		if (!valid) {
			ev.target.setCustomValidity(t('destination_validation'));
			ev.target.reportValidity();
		}
	};

	return (
		<Row title={t('destination_tooltip')}>
			{t('param_destination')}
			<Input
				type="text"
				value={destination ?? ''}
				onChange={onChange}
				placeholder={t('destination_menu')}
				pattern={doorDestinationRegex.source}
				onFocus={onFocus}
				onBlur={onBlur}
			/>
		</Row>
	);
};

export default DestinationParam;
