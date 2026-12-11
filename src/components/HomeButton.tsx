import React, { type FunctionComponent } from 'react';
import styled from '@emotion/styled';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHome } from '@fortawesome/free-solid-svg-icons';

import { useEditorHost } from '../hooks/useHost';
import { buttonCss } from '../utils/buttons';

const Button = styled.button`
	${buttonCss}
`;

const HomeButton: FunctionComponent = () => {
	const { onHome } = useEditorHost();

	if (!onHome) return null;

	return (
		<Button onClick={onHome}>
			<FontAwesomeIcon icon={faHome} />
			&#32;
			Home
		</Button>
	);
};

export default HomeButton;
