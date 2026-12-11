import React, { type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faThumbtack } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { setEntityStatic } from '../store/levelSlice';

type Props = {
	entityId: string;
	isStatic: boolean;
};

const StaticParam: FunctionComponent<Props> = ({ entityId, isStatic }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();

	const onToggleStatic = (ev: ChangeEvent<HTMLInputElement>): void => {
		dispatch(setEntityStatic({ id: entityId, isStatic: ev.target.checked }));
	};

	return (
		<label>
			<FontAwesomeIcon icon={faThumbtack} />
			&#32;
			{t('param_static')}
			&#32;
			<input type="checkbox" checked={isStatic} onChange={onToggleStatic} />
		</label>
	);
};

export default StaticParam;
