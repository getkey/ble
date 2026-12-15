import React, { type FunctionComponent } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBomb } from '@fortawesome/free-solid-svg-icons';

import { AmmoType } from '../types/entity';

// the game's colors (apps/game play/colors.ts): that's how players tell the shots apart
const bombColor = '#ff8000';
const grenadeColor = '#e00000';

// FontAwesome has no grenade: a grooved oval body, a cap and a lever
const GrenadeIcon: FunctionComponent = () => (
	<svg viewBox="0 0 16 16" width="1em" height="1em" aria-hidden="true" style={{ color: grenadeColor }}>
		<ellipse cx="8" cy="10" rx="4.5" ry="5.5" fill="currentColor" />
		<path d="M3.5 8.5 H12.5 M3.5 11.5 H12.5 M8 4.5 V15.5" stroke="white" strokeWidth="1" />
		<rect x="5.5" y="1.5" width="5" height="3" rx="0.5" fill="currentColor" />
		<path d="M10.5 2 L14.5 4.5 L13.7 5.7 L10.5 3.7 Z" fill="currentColor" />
	</svg>
);

/** The icon of an ammo type; nothing for an empty slot */
const AmmoIcon: FunctionComponent<{ ammo: AmmoType }> = ({ ammo }) => {
	switch (ammo) {
		case AmmoType.bullet:
			return <FontAwesomeIcon icon={faBomb} style={{ color: bombColor }} />;
		case AmmoType.grenade:
			return <GrenadeIcon />;
		case AmmoType.empty:
			return null;
	}
};

export default AmmoIcon;
