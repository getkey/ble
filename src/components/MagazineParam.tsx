import React, {
	useEffect,
	useRef,
	useState,
	type FunctionComponent,
	type KeyboardEvent,
	type PointerEvent,
} from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faXmark } from '@fortawesome/free-solid-svg-icons';

import { ammoLabelKeys } from '../aliases';
import { useEditorDispatch } from '../hooks/useEditorStore';
import { moveSlot, trimMagazine } from '../store/geometry';
import { setHoppiAmmo } from '../store/levelSlice';
import { AmmoType } from '../types/entity';
import AmmoIcon from './AmmoIcon';
import Menu from './Menu';
import { theme } from './ui';

/** How far (px) the pointer must move on a tile before it drags instead of clicking */
const DRAG_THRESHOLD = 4;
const { accent, line } = theme;
/** Darker than the other tiles' border, for empty slots (dashed) and on hover */
const lineStrong = '#7f9a9a';

const Strip = styled.div`
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 6px;
	/* room for the crosses sticking out of the tiles */
	padding: 5px 6px 5px 2px;
	border-radius: 4px;
	&:focus-visible {
		outline: 2px solid ${accent};
		outline-offset: -2px;
	}

	/* a phone held sideways has the height for one line, which scrolls */
	.sideways & {
		flex: none;
		flex-wrap: nowrap;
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

const Tile = styled.button<{ empty?: boolean }>`
	width: var(--ble-control);
	height: var(--ble-control);
	padding: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 16px;
	color: ${theme.text};
	background: ${theme.raised};
	border: 2px ${({ empty }) => (empty ? `dashed ${lineStrong}` : `solid ${line}`)};
	border-radius: 4px;
	&:hover {
		border-color: ${lineStrong};
	}
	cursor: grab;

	touch-action: none;
	/* a finger moving along the line scrolls it; lifting the tile up or down first drags it */
	.sideways & {
		touch-action: pan-x;
	}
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

	/* easier to hit than it looks */
	&::after {
		content: '';
		position: absolute;
		inset: -6px;
	}
	@media (pointer: coarse) {
		width: 20px;
		height: 20px;
		font-size: 12px;
	}
`;

const EmptySquare = styled.span`
	display: inline-block;
	width: 0.9em;
	height: 0.9em;
	border: 1px dashed ${lineStrong};
	border-radius: 2px;
`;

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
};

/** Hoppi's limited ammo: a tile per shot, first shot on the left, to click (change), drag (reorder) or remove */
const MagazineParam: FunctionComponent<Props> = ({ entityId, magazine }) => {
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
		// the strip itself when the last shot is gone, so that the keys keep going to it
		(magazine.length === 0 ? strip.current : tiles.current[Math.min(focusIndex, magazine.length - 1)])?.focus();
		setFocusIndex(null);
	}, [focusIndex, magazine.length]);

	// where the shots are on one scrolling line, keep the end in view while adding
	const count = useRef(magazine.length);
	useEffect(() => {
		if (magazine.length > count.current) strip.current?.lastElementChild?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
		count.current = magazine.length;
	}, [magazine.length]);

	const set = (next: AmmoType[]): void => {
		dispatch(setHoppiAmmo({ id: entityId, ammo: { magazine: next } }));
	};
	const append = (ammo: AmmoType): void => set([...magazine, ammo]);
	const removeAt = (index: number): void => set(magazine.filter((_, i) => i !== index));
	const cycleAt = (index: number): void => set(magazine.map((ammo, i) => (i === index ? cycle[ammo] : ammo)));
	/** How many slots stay when Hoppi is deselected: not the empty ones after the last shot */
	const kept = trimMagazine([...magazine].reverse()).length;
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
		} else if (ev.key === 'Backspace' || ev.key === 'Delete') {
			// also with no shot left: elsewhere in the editor these delete Hoppi
			ev.preventDefault();
			if (ev.key === 'Backspace' && ev.target === ev.currentTarget && magazine.length > 0) removeAt(magazine.length - 1);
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
						title={index >= kept ? t('magazine_empty_last_hint') : ammo === AmmoType.empty ? t('magazine_empty_hint') : label(ammo)}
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
						onClick={() => {
							removeAt(index);
							setFocusIndex(index);
						}}
					>
						<FontAwesomeIcon icon={faXmark} />
					</Remove>
				</Slot>
			))}
			<Menu
				label={t('magazine_add')}
				entries={[AmmoType.bullet, AmmoType.grenade, AmmoType.empty].map((ammo) => ({
					key: ammo,
					icon: ammo === AmmoType.empty ? <EmptySquare /> : <AmmoIcon ammo={ammo} />,
					label: label(ammo),
					title: ammo === AmmoType.empty ? t('magazine_empty_hint') : undefined,
					onSelect: () => append(ammo),
				}))}
			>
				<FontAwesomeIcon icon={faPlus} />
			</Menu>
		</Strip>
	);
};

export default MagazineParam;
