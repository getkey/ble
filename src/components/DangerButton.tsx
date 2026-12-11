import React, { type FunctionComponent, type MouseEvent, type ReactNode } from 'react';
import styled from '@emotion/styled';

import { buttonCss } from '../utils/buttons';

const Button = styled.button`
	${buttonCss}
	background-color: red;
	border-color: red;
	box-shadow: none;
	color: white;

	&:active {
		background: white;
		color: red;
	}
`;

type Props = {
	onClick?: (ev: MouseEvent) => unknown;
	title?: string;
	children: ReactNode;
};

const DangerButton: FunctionComponent<Props> = ({ onClick, ...props }) => {
	function clickHandler(ev: MouseEvent): void {
		if (onClick === undefined) return;
		onClick(ev);
	}

	return (
		<Button {...props} onClick={onClick ? clickHandler : undefined} />
	);
};

export default DangerButton;
