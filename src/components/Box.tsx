import React, { type FunctionComponent, type ReactNode } from 'react';
import styled from '@emotion/styled';

import { selectColor } from '../config';
import { hexToString } from '../utils/color';

const Container = styled.div`
	background-color: white;
	max-width: min-content;

	position: absolute;
	top: 100%;
	inset-inline-end: 0;
	max-height: 100vh;
	overflow-x: auto;

	& > * {
		padding: 8px;
	}
`;
export const Title = styled.h2`
	background-color: ${hexToString(selectColor)};
	margin: 0;
	/* hide part of title if too big */
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
	max-width: 25ch;
`;
export const Content = styled.div`
	display: flex;
	flex-direction: column;
`;

type Props = {
	title?: string;
	children?: ReactNode;
};

const Box: FunctionComponent<Props> = ({ children, title }) => {
	if (title === undefined) {
		return (
			<Container>
				{children}
			</Container>
		);
	}

	return (
		<Container>
			<Title>{title}</Title>
			<Content>
				{children}
			</Content>
		</Container>
	);
};

export default Box;
