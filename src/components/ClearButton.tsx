import React, { type FunctionComponent } from 'react';
import styled from '@emotion/styled';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSoap } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { clearLevel } from '../store/levelSlice';
import { buttonCss } from '../utils/buttons';

const Button = styled.button`
	${buttonCss}
`;

const ClearButton: FunctionComponent = () => {
	const dispatch = useEditorDispatch();

	function onClear(): void {
		dispatch(clearLevel());
	}

	return (
		<Button onClick={onClear}>
			<FontAwesomeIcon icon={faSoap} />
			&#32;
			Clear
		</Button>
	);
};

export default ClearButton;
