import React, { type FunctionComponent, type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
	faArrowPointer,
	faClone,
	faDrawPolygon,
	faEllipsis,
	faHouse,
	faObjectGroup,
	faRotateLeft,
	faRotateRight,
	faSliders,
	faTrash,
	faXmark,
} from '@fortawesome/free-solid-svg-icons';

import { BlockType } from '../types/entity';
import { Tool, type Material } from '../types/tool';

/** The game's icons: solid ones */
const solid = {
	home: faHouse,
	undo: faRotateLeft,
	redo: faRotateRight,
	menu: faEllipsis,
	duplicate: faClone,
	more: faSliders,
	delete: faTrash,
	several: faObjectGroup,
	close: faXmark,
	add_corners: faDrawPolygon,
	[Tool.select]: faArrowPointer,
} as const;

/** What the tools add, drawn as it looks in the level (Hoppi.tsx, Door.tsx, look.ts) */
const drawn = {
	[Tool.shape]: <path d="M3 9 12 3l9 7-3 11H6z" fill="#505a5a" stroke="#fff" strokeWidth="2" />,
	[Tool.circle]: <circle cx="12" cy="12" r="9" fill="#505a5a" stroke="#fff" strokeWidth="2" />,
	[Tool.hoppi]: (
		<>
			<path d="M3 3h18v18H3z" fill="#999d2a" stroke="#ffff14" strokeWidth="2" />
			<path d="M9 7.5h2v5H9zM14 9h2v3h-2zM11.5 15h2v2h-2z" fill="#fff" />
		</>
	),
	[Tool.door]: (
		<>
			<path d="M5 2h14v20H5z" fill="#235a28" stroke="#7dff63" strokeWidth="2" />
			<path d="M19 2l-5 3v14l5 3" fill="#235a28" stroke="#0f0" strokeWidth="1.5" />
			<path d="M15.8 12v2" stroke="#0f0" strokeWidth="1.2" />
		</>
	),
	// a letter of the level's pixel font
	[Tool.text]: <path d="M3 3h18v5h-3V6h-4v12h3v3H7v-3h3V6H6v2H3z" fill="#fff" />,
	front: <path d="M3 3h11v4H7v7H3zM9 9h12v12H9z" fill="currentColor" fillRule="evenodd" />,
	back: (
		<>
			<path d="M3 3h12v4H7v8H3z" fill="currentColor" />
			<path d="M10 10h10v10H10z" fill="none" stroke="currentColor" strokeWidth="2" />
		</>
	),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof solid | keyof typeof drawn;

/** Undo and redo point the way the text runs */
const mirrored: ReadonlySet<IconName> = new Set(['undo', 'redo']);

export const Icon: FunctionComponent<{ name: IconName; size?: number }> = ({ name, size = 16 }) => (name in solid ? (
	<FontAwesomeIcon
		icon={solid[name as keyof typeof solid]}
		className={mirrored.has(name) ? 'ble-mirrored' : undefined}
		style={{ width: size, height: size * 0.95 }}
	/>
) : (
	<svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">{drawn[name as keyof typeof drawn]}</svg>
));

const materials: Record<Material, { color: string; glyph: string }> = {
	[BlockType.normal]: { color: '#ffffff', glyph: '' },
	[BlockType.ice]: { color: '#00ffff', glyph: 'M12 7v10M7.7 9.5l8.6 5M16.3 9.5l-8.6 5' },
	[BlockType.bouncy]: { color: '#ff9900', glyph: 'M8 7h8l-8 3.3 8 3.3-8 3.4h8' },
	[BlockType.breakable]: { color: '#a64dff', glyph: 'M13 3l-3 6 4 3-3 4 1 5' },
	[BlockType.deadly]: { color: '#ff3b3b', glyph: 'M12 6.5c3 3 4 4.5 4 7a4 4 0 0 1-8 0c0-1.5 1-2.5 1.5-3.5l1.5 1.5z' },
	paint: { color: '#7f9a9a', glyph: 'M17 7l-5 5.5M12 12.5c-3-1.5-4.5 1-5 4 3 .5 6 0 5-4' },
};

/** A swatch of the material, with a sign of its own so that it isn't told by its colour alone */
export const MaterialIcon: FunctionComponent<{ material: Material }> = ({ material }) => {
	const { color, glyph } = materials[material];
	return (
		<svg viewBox="0 0 24 24" width="24" height="24" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<rect x="3" y="3" width="18" height="18" rx="2" fill={color} fillOpacity="0.3" stroke={color} strokeWidth="2" />
			<path d={glyph} stroke="#ffffff" strokeWidth="1.6" />
		</svg>
	);
};
