import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHome } from '@fortawesome/free-solid-svg-icons';

import { useEditorHost } from '../hooks/useHost';
import { buttonCss } from '../utils/buttons';

const Button = styled.button`
	${buttonCss}
`;

const HomeButton: FunctionComponent = () => {
	const { t } = useTranslation();
	const { onHome } = useEditorHost();

	if (!onHome) return null;

	return (
		<Button onClick={onHome}>
			<FontAwesomeIcon icon={faHome} />
			&#32;
			{t('home')}
		</Button>
	);
};

export default HomeButton;
