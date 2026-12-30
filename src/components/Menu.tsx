import React, {
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
	type FunctionComponent,
	type KeyboardEvent,
	type ReactNode,
} from 'react';
import styled from '@emotion/styled';

import { IconButton, controlCss, theme } from './ui';

const MenuAnchor = styled.div`
	position: relative;
	flex: none;
`;

// fixed, so a bar that scrolls (so clips) doesn't cut it: placed by Menu, inside the window
const Popup = styled.div`
	position: fixed;
	z-index: 10;
	box-sizing: border-box;
	max-height: calc(100% - 8px);
	overflow-y: auto;
	display: flex;
	flex-direction: column;
	padding: 4px;
	background: ${theme.onPrimary};
	color: ${theme.text};
	border: 2px solid ${theme.primary};
	border-radius: 6px;
	box-shadow: 0 4px 16px rgba(0, 0, 0, 0.5);

	/* a phone held sideways: a long menu in two columns */
	&.long {
		@media (max-height: 559px) {
			display: grid;
			grid-template-columns: auto auto;
			column-gap: 8px;
		}
	}
`;

const MenuItem = styled.button<{ danger?: boolean }>`
	${controlCss}
	display: flex;
	align-items: center;
	gap: 8px;
	min-height: var(--ble-control);
	padding: 0 12px;
	white-space: nowrap;
	text-align: start;
	color: ${({ danger }) => (danger ? theme.danger : theme.text)};

	&:focus-visible {
		background: ${theme.raised};
		outline: none;
	}
	@media (hover: hover) {
		&:hover:not([aria-disabled=true]) {
			background: ${theme.raised};
		}
	}
`;

/** More entries than this and the menu may take two columns */
const LONG_MENU = 6;

export type MenuEntry = {
	key: string;
	icon?: ReactNode;
	label: string;
	title?: string;
	danger?: boolean;
	disabled?: boolean;
	onSelect: () => void;
};

/** A button opening a small menu; `title` on an entry explains it */
const Menu: FunctionComponent<{ entries: MenuEntry[]; label: string; children: ReactNode }> = ({
	entries,
	label,
	children,
}) => {
	const [open, setOpen] = useState(false);
	const [active, setActive] = useState(0);
	const anchor = useRef<HTMLDivElement>(null);
	const button = useRef<HTMLButtonElement>(null);
	const items = useRef<Array<HTMLButtonElement | null>>([]);
	const menu = useRef<HTMLDivElement>(null);
	const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

	// under the button, its end edge on the button's (towards the canvas), but always inside the window
	useLayoutEffect(() => {
		if (!open || !button.current || !menu.current) {
			setPosition(null);
			return;
		}
		const at = button.current.getBoundingClientRect();
		const { width, height } = menu.current.getBoundingClientRect();
		const rtl = getComputedStyle(button.current).direction === 'rtl';
		const margin = 4;
		const left = rtl ? at.left : at.right - width;
		const below = at.bottom + 2;
		setPosition({
			left: Math.min(Math.max(left, margin), window.innerWidth - width - margin),
			top: below + height > window.innerHeight - margin ? Math.max(margin, at.top - 2 - height) : below,
		});
	}, [open]);

	// it's placed once: close it when what it's placed against moves
	useEffect(() => {
		if (!open) return undefined;
		const onMove = (ev: Event): void => {
			if (ev.target instanceof Node && menu.current?.contains(ev.target)) return;
			setOpen(false);
		};
		window.addEventListener('resize', onMove);
		window.addEventListener('scroll', onMove, true);
		return () => {
			window.removeEventListener('resize', onMove);
			window.removeEventListener('scroll', onMove, true);
		};
	}, [open]);

	// once it's placed (a hidden item can't take the focus)
	useEffect(() => {
		if (open && position) items.current[active]?.focus();
	}, [open, position, active]);

	// close on a press anywhere else
	useEffect(() => {
		if (!open) return undefined;
		const onDown = (ev: Event): void => {
			if (!anchor.current?.contains(ev.target as Node)) setOpen(false);
		};
		document.addEventListener('pointerdown', onDown);
		return () => document.removeEventListener('pointerdown', onDown);
	}, [open]);

	const close = (): void => {
		setOpen(false);
		button.current?.focus();
	};
	const pick = (entry: MenuEntry): void => {
		if (entry.disabled) return;
		entry.onSelect();
		close();
	};

	const onMenuKeyDown = (ev: KeyboardEvent<HTMLDivElement>): void => {
		if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
			ev.preventDefault();
			ev.stopPropagation();
			setActive((index) => (index + (ev.key === 'ArrowDown' ? 1 : entries.length - 1)) % entries.length);
		} else if (ev.key === 'Escape') {
			ev.preventDefault();
			ev.stopPropagation();
			close();
		} else if (ev.key === 'Tab') {
			setOpen(false);
		} else if (ev.key === ' ' || ev.key === 'Enter') {
			// the item clicks itself; keep Space from also switching the editor to pan
			ev.stopPropagation();
		}
	};

	return (
		<MenuAnchor ref={anchor}>
			<IconButton
				ref={button}
				type="button"
				aria-haspopup="menu"
				aria-expanded={open}
				aria-label={label}
				title={label}
				onClick={() => {
					setActive(0);
					setOpen(!open);
				}}
				onKeyDown={(ev) => {
					if (ev.key === ' ' || ev.key === 'Enter') ev.stopPropagation();
					if (ev.key === 'ArrowDown') {
						ev.preventDefault();
						setActive(0);
						setOpen(true);
					}
				}}
			>
				{children}
			</IconButton>
			{open && (
				<Popup
					ref={menu}
					role="menu"
					className={entries.length > LONG_MENU ? 'long' : undefined}
					onKeyDown={onMenuKeyDown}
					style={position ?? { top: 0, left: 0, visibility: 'hidden' }}
				>
					{entries.map((entry, index) => (
						<MenuItem
							key={entry.key}
							ref={(el) => { items.current[index] = el; }}
							type="button"
							role="menuitem"
							tabIndex={index === active ? 0 : -1}
							title={entry.title}
							danger={entry.danger}
							aria-disabled={entry.disabled}
							onClick={() => pick(entry)}
						>
							{entry.icon}
							{entry.label}
						</MenuItem>
					))}
				</Popup>
			)}
		</MenuAnchor>
	);
};

export default Menu;
