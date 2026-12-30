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
	border: 2px solid ${theme.primary};
	border-radius: 6px;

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
		font-size: 1.3em;
		text-shadow: ${theme.glow};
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
	const pressedBeside = useRef(false);
	const titleId = useId();

	useEffect(() => {
		const dialog = ref.current;
		// StrictMode runs this twice, and showing an open dialog throws
		if (dialog && !dialog.open) dialog.showModal();
	}, []);

	// `onClose` follows once it's closed: first the field being edited loses the focus, which finishes the edit, and
	// the focus goes back to where it was
	const close = (): void => ref.current?.close();

	const isBeside = ({ clientX, clientY }: { clientX: number; clientY: number }): boolean => {
		const { left, right, top, bottom } = ref.current!.getBoundingClientRect();
		return clientX < left || clientX > right || clientY < top || clientY > bottom;
	};

	return (
		<Frame
			ref={ref}
			aria-labelledby={titleId}
			onClose={onClose}
			onPointerDown={(ev) => {
				pressedBeside.current = ev.target === ref.current && isBeside(ev);
			}}
			// once released, so that the press doesn't go on to what's behind
			onClick={(ev) => {
				if (pressedBeside.current && isBeside(ev)) close();
			}}
		>
			<Heading>
				<h2 id={titleId}>{title}</h2>
				<IconButton type="button" aria-label={t('close')} title={t('close')} onClick={close}>
					<Icon name="close" />
				</IconButton>
			</Heading>
			{children}
		</Frame>
	);
};

export default Dialog;
