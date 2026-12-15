import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSoap } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { clearLevel } from '../store/levelSlice';
import { Button } from '../utils/buttons';


const ClearButton: FunctionComponent = () => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();

	function onClear(): void {
		dispatch(clearLevel());
	}

	return (
		<Button onClick={onClear}>
			<FontAwesomeIcon icon={faSoap} />
			&#32;
			{t('clear')}
		</Button>
	);
};

export default ClearButton;
