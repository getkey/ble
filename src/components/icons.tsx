import React, { type FunctionComponent } from 'react';

import { BlockType } from '../types/entity';
import { Tool, type Material } from '../types/tool';

const paths = {
	home: 'M3 11 12 4l9 7M6 9v11h12V9',
	undo: 'M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-4',
	redo: 'm16 5 4 4-4 4M20 9H10a5 5 0 0 0 0 10h4',
	menu: 'M5 12h.01M12 12h.01M19 12h.01',
	duplicate: 'M8 8h12v12H8zM16 8V4H4v12h4M14 11v6M11 14h6',
	more: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
	delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
	several: 'M4 4h9v9H4zM12 18h8M16 14v8',
	close: 'M6 6l12 12M18 6 6 18',
	[Tool.select]: 'M6 3l12 9-6 1 3 7-3 1-3-7-3 4z',
	add_corners: 'M12 21H6L3 9l9-6 9 6-1 3M18 15v6M15 18h6',
	[Tool.shape]: 'M5 19 3 8l9-5 9 8-6 8z',
	[Tool.circle]: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
	[Tool.hoppi]: 'M4 4h16v16H4zM10 9v4M14 9v4M12 16v.5',
	[Tool.door]: 'M6 21V3h12v18zM14 12v1',
	[Tool.text]: 'M5 6V4h14v2M12 4v16M9 20h6',
} as const;

export type IconName = keyof typeof paths | 'front' | 'back';

/** Undo and redo point the way the text runs */
const mirrored: ReadonlySet<IconName> = new Set(['undo', 'redo']);

export const Icon: FunctionComponent<{ name: IconName; size?: number }> = ({ name, size = 20 }) => (
	<svg
		viewBox="0 0 24 24"
		width={size}
		height={size}
		fill="none"
		stroke="currentColor"
		strokeWidth={name === 'menu' ? 4 : 2}
		strokeLinecap="round"
		strokeLinejoin="round"
		aria-hidden="true"
		className={mirrored.has(name) ? 'ble-mirrored' : undefined}
	>
		{name === 'front' || name === 'back' ? (
			<>
				<path d="M8 15H4V4h11v4" fill={name === 'back' ? 'currentColor' : 'none'} />
				<rect x="9" y="9" width="11" height="11" fill={name === 'front' ? 'currentColor' : 'none'} />
			</>
		) : <path d={paths[name]} />}
	</svg>
);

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
