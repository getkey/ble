import styled from '@emotion/styled';

import { focusRingCss } from '../utils/buttons';

export default styled.button`
	font-size: 100%;
	font-family: inherit;
	border: 0;
	padding: 0;
	background: none;
	cursor: pointer;

	${focusRingCss}
`;
