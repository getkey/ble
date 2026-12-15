import React, {
	Fragment,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
	type FunctionComponent,
	type KeyboardEvent,
	type PointerEvent,
	type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCaretDown, faInfinity, faPlus, faXmark } from '@fortawesome/free-solid-svg-icons';

import { ammoLabelKeys } from '../aliases';
import { darkSlateGray, selectColor } from '../config';
import { useEditorDispatch } from '../hooks/useEditorStore';
import { moveSlot } from '../store/geometry';
import { setHoppiAmmo } from '../store/levelSlice';
import { AmmoType } from '../types/entity';
import { hexToString } from '../utils/color';
import AmmoIcon from './AmmoIcon';

export const TILE = 28;
/** How far (px) the pointer must move on a tile before it drags instead of clicking */
const DRAG_THRESHOLD = 4;
const ink = hexToString(darkSlateGray);
const accent = hexToString(selectColor);
/** Tile borders: light, so the icons stand out; darker for empty slots (dashed) and on hover */
const line = '#c9d1d1';
const lineStrong = '#8d9999';

const Strip = styled.div`
	display: flex;
	flex-wrap: wrap;
	gap: 4px;
	border-radius: 4px;
	&:focus-visible {
		outline: 2px solid ${accent};
	}
`;

/** `dropOn`: the side (on screen) where the dragged tile would land */
const Slot = styled.div<{ dropOn: 'left' | 'right' | null; dragged: boolean }>`
	position: relative;
	opacity: ${({ dragged }) => (dragged ? 0.4 : 1)};
	box-shadow: ${({ dropOn }) =>
		dropOn === 'left' ? `-4px 0 0 -1px ${accent}` : dropOn === 'right' ? `4px 0 0 -1px ${accent}` : 'none'};

	&:hover > .remove, &:focus-within > .remove {
		visibility: visible;
	}
	@media (hover: none) {
		& > .remove {
			visibility: visible;
		}
	}
`;

export const Tile = styled.button<{ empty?: boolean }>`
	width: ${TILE}px;
	height: ${TILE}px;
	padding: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 16px;
	color: ${ink};
	background: white;
	border: 1px ${({ empty }) => (empty ? `dashed ${lineStrong}` : `solid ${line}`)};
	border-radius: 4px;
	&:hover {
		border-color: ${lineStrong};
	}
	cursor: grab;
	touch-action: none;
	&:focus-visible {
		outline: 2px solid ${accent};
		outline-offset: 1px;
	}
`;

const Remove = styled.button`
	visibility: hidden;
	position: absolute;
	top: -7px;
	inset-inline-end: -7px;
	width: 16px;
	height: 16px;
	padding: 0;
	font-size: 10px;
	line-height: 1;
	border: none;
	border-radius: 50%;
	color: white;
	background: ${accent};
	cursor: pointer;
`;

const MenuAnchor = styled.div`
	position: relative;
`;

const MenuButton = styled(Tile)`
	width: auto;
	padding: 0 4px;
	gap: 2px;
	cursor: pointer;
	border-style: solid;
`;

// fixed, so the panel (which scrolls, so clips) doesn't cut it: placed by ShotMenu, inside the window
const Menu = styled.div`
	position: fixed;
	z-index: 10;
	display: flex;
	flex-direction: column;
	padding: 2px;
	background: white;
	border: 1px solid ${line};
	border-radius: 4px;
	box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
`;

const MenuItem = styled.button`
	display: flex;
	align-items: center;
	gap: 6px;
	padding: 4px 8px;
	white-space: nowrap;
	font: inherit;
	color: ${ink};
	background: none;
	border: none;
	border-radius: 2px;
	cursor: pointer;
	text-align: start;
	&:hover, &:focus-visible {
		background: ${hexToString(selectColor)}22;
		outline: none;
	}
`;

const EmptySquare = styled.span`
	display: inline-block;
	width: 0.9em;
	height: 0.9em;
	border: 1px dashed ${lineStrong};
	border-radius: 2px;
`;

const Separator = styled.hr`
	margin: 2px 4px;
	border: none;
	border-top: 1px solid ${line};
`;

/** A small ∞ in a tile's bottom corner: the tile is infinite ammo (leave it room: it sticks out) */
export const InfiniteBadge = styled.span`
	position: absolute;
	bottom: -6px;
	inset-inline-end: -6px;
	width: 15px;
	height: 15px;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 9px;
	color: white;
	background: ${ink};
	border-radius: 50%;
	pointer-events: none;
`;

export type MenuEntry = {
	key: string;
	icon: ReactNode;
	label: string;
	title?: string;
	separatorBefore?: boolean;
	onSelect: () => void;
};

/** A button opening a small menu (the shots to append, switching between infinite and limited ammo) */
export const ShotMenu: FunctionComponent<{ entries: MenuEntry[]; label: string; children: ReactNode }> = ({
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
			<MenuButton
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
			</MenuButton>
			{open && (
				<Menu
					ref={menu}
					role="menu"
					onKeyDown={onMenuKeyDown}
					style={position ?? { top: 0, left: 0, visibility: 'hidden' }}
				>
					{entries.map((entry, index) => (
						<Fragment key={entry.key}>
							{entry.separatorBefore && <Separator />}
							<MenuItem
								ref={(el) => { items.current[index] = el; }}
								type="button"
								role="menuitem"
								tabIndex={index === active ? 0 : -1}
								title={entry.title}
								onClick={() => pick(entry)}
							>
								{entry.icon}
								{entry.label}
							</MenuItem>
						</Fragment>
					))}
				</Menu>
			)}
		</MenuAnchor>
	);
};

const cycle: Record<AmmoType, AmmoType> = {
	[AmmoType.bullet]: AmmoType.grenade,
	[AmmoType.grenade]: AmmoType.empty,
	[AmmoType.empty]: AmmoType.bullet,
};
const keyAmmo: Record<string, AmmoType> = { b: AmmoType.bullet, g: AmmoType.grenade, e: AmmoType.empty };

type Drag = {
	index: number;
	pointerId: number;
	startX: number;
	startY: number;
	active: boolean;
	insertAt: number;
	rtl: boolean;
};

type Props = {
	entityId: string;
	/** in firing order */
	magazine: AmmoType[];
	/** switches to infinite ammo */
	onInfinite: () => void;
};

/** Hoppi's limited ammo: a tile per shot, first shot on the left, to click (change), drag (reorder) or remove */
const MagazineParam: FunctionComponent<Props> = ({ entityId, magazine, onInfinite }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();
	const tiles = useRef<Array<HTMLButtonElement | null>>([]);
	const strip = useRef<HTMLDivElement>(null);
	/** Whether the strip runs right to left (Arabic): then the first shot is on the right */
	const isRtl = (): boolean => strip.current !== null && getComputedStyle(strip.current).direction === 'rtl';
	// pointer events can come faster than React renders: the handlers read the ref, the render the state
	const dragRef = useRef<Drag | null>(null);
	const [drag, setDragState] = useState<Drag | null>(null);
	const setDrag = (next: Drag | null): void => {
		dragRef.current = next;
		setDragState(next);
	};
	const suppressClick = useRef(false);
	const [focusIndex, setFocusIndex] = useState<number | null>(null);

	useEffect(() => {
		if (focusIndex === null) return;
		tiles.current[Math.min(focusIndex, magazine.length - 1)]?.focus();
		setFocusIndex(null);
	}, [focusIndex, magazine.length]);

	const set = (next: AmmoType[]): void => {
		dispatch(setHoppiAmmo({ id: entityId, ammo: { magazine: next } }));
	};
	const append = (ammo: AmmoType): void => set([...magazine, ammo]);
	const removeAt = (index: number): void => set(magazine.filter((_, i) => i !== index));
	const cycleAt = (index: number): void => set(magazine.map((ammo, i) => (i === index ? cycle[ammo] : ammo)));
	const label = (ammo: AmmoType): string => t(ammoLabelKeys[ammo]);

	/**
	 * Where a tile dropped at (`clientX`, `clientY`) goes: before the first tile that comes after that point in
	 * reading order (the tiles wrap onto rows)
	 */
	const insertionAt = (clientX: number, clientY: number, rtl: boolean): number => {
		const index = tiles.current.slice(0, magazine.length).findIndex((tile) => {
			if (!tile) return false;
			const rect = tile.getBoundingClientRect();
			if (clientY < rect.top) return true; // a row below the point
			if (clientY > rect.bottom) return false; // a row above it
			const middle = rect.left + rect.width / 2;
			return rtl ? clientX > middle : clientX < middle;
		});
		return index === -1 ? magazine.length : index;
	};

	const onPointerDown = (index: number) => (ev: PointerEvent<HTMLButtonElement>): void => {
		if (ev.button !== 0) return;
		ev.currentTarget.setPointerCapture(ev.pointerId);
		setDrag({
			index,
			pointerId: ev.pointerId,
			startX: ev.clientX,
			startY: ev.clientY,
			active: false,
			insertAt: index,
			rtl: isRtl(),
		});
	};
	const onPointerMove = (ev: PointerEvent<HTMLButtonElement>): void => {
		const drag = dragRef.current;
		if (!drag || ev.pointerId !== drag.pointerId) return;
		const moved = Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY) > DRAG_THRESHOLD;
		if (!drag.active && !moved) return;
		setDrag({ ...drag, active: true, insertAt: insertionAt(ev.clientX, ev.clientY, drag.rtl) });
	};
	const onPointerUp = (ev: PointerEvent<HTMLButtonElement>): void => {
		const drag = dragRef.current;
		if (!drag || ev.pointerId !== drag.pointerId) return;
		if (drag.active) {
			// the click that follows the release is the end of the drag, not a click on the tile
			suppressClick.current = true;
			const { index, insertAt } = drag;
			if (insertAt !== index && insertAt !== index + 1) {
				set(moveSlot(magazine, index, insertAt));
				setFocusIndex(insertAt > index ? insertAt - 1 : insertAt);
			}
		}
		setDrag(null);
	};
	const onTileClick = (index: number) => (): void => {
		if (suppressClick.current) {
			suppressClick.current = false;
			return;
		}
		cycleAt(index);
	};

	const onTileKeyDown = (index: number) => (ev: KeyboardEvent<HTMLButtonElement>): void => {
		if (ev.key === ' ' || ev.key === 'Enter') {
			// the button clicks itself; keep Space from also switching the editor to pan
			ev.stopPropagation();
		} else if (ev.key === 'Delete' || ev.key === 'Backspace') {
			ev.preventDefault();
			ev.stopPropagation();
			removeAt(index);
			setFocusIndex(Math.max(0, index - (ev.key === 'Backspace' ? 1 : 0)));
		} else if (ev.altKey && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) {
			ev.preventDefault();
			ev.stopPropagation();
			// the arrows go the way they point on screen, whatever the reading direction
			const to = index + ((ev.key === 'ArrowLeft') !== isRtl() ? -1 : 1);
			if (to < 0 || to >= magazine.length) return;
			set(moveSlot(magazine, index, to > index ? to + 1 : to));
			setFocusIndex(to);
		} else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
			ev.preventDefault();
			tiles.current[index + ((ev.key === 'ArrowLeft') !== isRtl() ? -1 : 1)]?.focus();
		}
	};

	// typing on the strip (or a tile in it) appends, like the old b/g/e text field
	const onStripKeyDown = (ev: KeyboardEvent<HTMLDivElement>): void => {
		if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
		const ammo = keyAmmo[ev.key.toLowerCase()];
		if (ammo) {
			ev.preventDefault();
			append(ammo);
		} else if (ev.key === 'Backspace' && ev.target === ev.currentTarget && magazine.length > 0) {
			ev.preventDefault();
			removeAt(magazine.length - 1);
		}
	};

	/** The side (on screen) of tile `index` where the dragged tile would land */
	const dropOn = (index: number): 'left' | 'right' | null => {
		if (!drag?.active) return null;
		const [before, after]: ['left' | 'right', 'left' | 'right'] = drag.rtl ? ['right', 'left'] : ['left', 'right'];
		if (drag.insertAt === index) return before;
		if (index === magazine.length - 1 && drag.insertAt === magazine.length) return after;
		return null;
	};

	return (
		<Strip
			ref={strip}
			tabIndex={0}
			role="group"
			aria-label={t('magazine_caption')}
			title={`${t('magazine_caption')}\n${t('magazine_keys')}`}
			onKeyDown={onStripKeyDown}
		>
			{magazine.map((ammo, index) => (
				<Slot
					// the slots have no identity: their position is what they are
					key={index}
					dragged={drag?.active === true && drag.index === index}
					dropOn={dropOn(index)}
				>
					<Tile
						ref={(el) => { tiles.current[index] = el; }}
						type="button"
						empty={ammo === AmmoType.empty}
						title={ammo === AmmoType.empty ? t('magazine_empty_hint') : label(ammo)}
						aria-label={`${index + 1}: ${label(ammo)}`}
						onClick={onTileClick(index)}
						onKeyDown={onTileKeyDown(index)}
						onPointerDown={onPointerDown(index)}
						onPointerMove={onPointerMove}
						onPointerUp={onPointerUp}
						onPointerCancel={() => setDrag(null)}
					>
						<AmmoIcon ammo={ammo} />
					</Tile>
					<Remove
						className="remove"
						type="button"
						tabIndex={-1}
						aria-label={t('magazine_remove', { position: index + 1 })}
						title={t('magazine_remove', { position: index + 1 })}
						onClick={() => removeAt(index)}
					>
						<FontAwesomeIcon icon={faXmark} />
					</Remove>
				</Slot>
			))}
			<ShotMenu
				label={t('magazine_add')}
				entries={[
					...[AmmoType.bullet, AmmoType.grenade, AmmoType.empty].map((ammo) => ({
						key: ammo,
						icon: ammo === AmmoType.empty ? <EmptySquare /> : <AmmoIcon ammo={ammo} />,
						label: label(ammo),
						title: ammo === AmmoType.empty ? t('magazine_empty_hint') : undefined,
						onSelect: () => append(ammo),
					})),
					{
						key: 'infinite',
						icon: <FontAwesomeIcon icon={faInfinity} />,
						label: t('ammo_infinite'),
						separatorBefore: true,
						onSelect: onInfinite,
					},
				]}
			>
				<FontAwesomeIcon icon={faPlus} />
				<FontAwesomeIcon icon={faCaretDown} widthAuto />
			</ShotMenu>
		</Strip>
	);
};

export default MagazineParam;
