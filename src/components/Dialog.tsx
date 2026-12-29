import React, { useEffect, useId, useRef, type FunctionComponent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';

import { Icon } from './icons';
import { IconButton, theme } from './ui';

const Frame = styled.dialog`
	box-sizing: border-box;
	width: 420px;
	max-width: calc(100vw - 16px);
	max-height: calc(100dvh - 16px);
	padding: 6px 14px 14px;
	overflow-y: auto;
	background: ${theme.panel};
	color: ${theme.text};
	border: 1px solid ${theme.line};
	border-radius: 8px;

	&::backdrop {
		background: rgba(0, 0, 0, 0.5);
	}
`;

const Heading = styled.div`
	display: flex;
	align-items: center;
	justify-content: space-between;

	h2 {
		margin: 0;
		font-size: 1.15em;
		font-weight: 600;
	}
`;

type Props = {
	title: string;
	onClose: () => void;
	children: ReactNode;
};

/** A window over the editor; Escape, its cross, or a press beside it closes it */
const Dialog: FunctionComponent<Props> = ({ title, onClose, children }) => {
	const { t } = useTranslation();
	const ref = useRef<HTMLDialogElement>(null);
	const titleId = useId();

	useEffect(() => {
		const dialog = ref.current;
		// StrictMode runs this twice, and showing an open dialog throws
		if (dialog && !dialog.open) dialog.showModal();
	}, []);

	return (
		<Frame
			ref={ref}
			aria-labelledby={titleId}
			onClose={onClose}
			onPointerDown={(ev) => {
				if (ev.target !== ref.current) return;
				const { left, right, top, bottom } = ref.current.getBoundingClientRect();
				if (ev.clientX < left || ev.clientX > right || ev.clientY < top || ev.clientY > bottom) onClose();
			}}
		>
			<Heading>
				<h2 id={titleId}>{title}</h2>
				<IconButton type="button" aria-label={t('close')} title={t('close')} onClick={onClose}>
					<Icon name="close" />
				</IconButton>
			</Heading>
			{children}
		</Frame>
	);
};

export default Dialog;
