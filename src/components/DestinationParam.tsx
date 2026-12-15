import React, { useEffect, useState, type ChangeEvent, type FocusEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faLink } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { useUndoGroupHandlers } from '../hooks/useUndoGroupHandlers';
import { setDoorDestination } from '../store/levelSlice';
import { doorDestinationRegex } from '../store/types';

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
		<label title={t('destination_tooltip')}>
			<FontAwesomeIcon icon={faLink} />
			&#32;
			{t('param_destination')}
			&#32;
			<input
				type="text"
				value={destination ?? ''}
				onChange={onChange}
				placeholder="https://bombhopper.io/?level=b3cd72ad-e47c-4aac-a720-3ea871d0330c"
				pattern={doorDestinationRegex.source}
				onFocus={onFocus}
				onBlur={onBlur}
			/>
		</label>
	);
};

export default DestinationParam;
