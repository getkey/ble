import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHouse } from '@fortawesome/free-solid-svg-icons';

import { useEditorHost } from '../hooks/useHost';
import { Button } from '../utils/buttons';


const HomeButton: FunctionComponent = () => {
	const { t } = useTranslation();
	const { onHome } = useEditorHost();

	if (!onHome) return null;

	return (
		<Button onClick={onHome}>
			<FontAwesomeIcon icon={faHouse} />
			&#32;
			{t('home')}
		</Button>
	);
};

export default HomeButton;
