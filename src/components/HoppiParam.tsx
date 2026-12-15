import React, { useEffect, useRef, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCaretDown, faInfinity } from '@fortawesome/free-solid-svg-icons';

import { ammoLabelKeys } from '../aliases';
import { useEditorDispatch } from '../hooks/useEditorStore';
import { hoppiAmmo, type HoppiAmmo } from '../store/geometry';
import { setHoppiAmmo } from '../store/levelSlice';
import type { HoppiEntity } from '../store/types';
import { AmmoType } from '../types/entity';
import AmmoIcon from './AmmoIcon';
import MagazineParam, { InfiniteBadge, ShotMenu, Tile } from './MagazineParam';

const Row = styled.div`
	display: flex;
	align-items: flex-start;
	gap: 4px;
	padding: 4px 2px;
`;

const InfiniteTile = styled(Tile)`
	position: relative;
	cursor: pointer;
	/* room for the ∞ badge sticking out of its corner */
	margin-inline-end: 6px;
	margin-bottom: 6px;
`;

type Props = {
	hoppi: HoppiEntity;
};

/** Hoppi's ammo on one row: one tile with ∞ (infinite ammo, click to swap bomb/grenade), or the shots one by one */
const HoppiParam: FunctionComponent<Props> = ({ hoppi }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();
	const ammo = hoppiAmmo(hoppi.params);

	const row = useRef<HTMLDivElement>(null);
	const switchedFromMenu = useRef(false);
	const mode = 'infinite' in ammo ? 'infinite' : 'limited';

	const setAmmo = (next: HoppiAmmo): void => {
		dispatch(setHoppiAmmo({ id: hoppi.id, ammo: next }));
	};
	const switchFromMenu = (next: HoppiAmmo): void => {
		switchedFromMenu.current = true;
		setAmmo(next);
	};

	// the menu that switched the mode is gone with it: keep the focus on the new mode's menu
	useEffect(() => {
		if (!switchedFromMenu.current) return;
		switchedFromMenu.current = false;
		row.current?.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')?.focus();
	}, [mode]);

	if ('magazine' in ammo) {
		return (
			<Row ref={row} role="group" aria-label={t('ammo')}>
				<MagazineParam
					entityId={hoppi.id}
					magazine={ammo.magazine}
					// keep the kind of its first real shot
					onInfinite={() => switchFromMenu({ infinite: ammo.magazine.find((shot) => shot !== AmmoType.empty) ?? AmmoType.bullet })}
				/>
			</Row>
		);
	}

	const kind = t(ammoLabelKeys[ammo.infinite]);
	return (
		<Row ref={row} role="group" aria-label={t('ammo')}>
			<InfiniteTile
				type="button"
				aria-label={`${t('ammo_infinite')}: ${kind}`}
				title={`${t('ammo_infinite')}: ${kind}\n${t('ammo_swap')}`}
				onClick={() => setAmmo({ infinite: ammo.infinite === AmmoType.bullet ? AmmoType.grenade : AmmoType.bullet })}
			>
				<AmmoIcon ammo={ammo.infinite} />
				<InfiniteBadge>
					<FontAwesomeIcon icon={faInfinity} />
				</InfiniteBadge>
			</InfiniteTile>
			<ShotMenu
				label={t('ammo_options')}
				entries={[{
					key: 'limited',
					icon: <AmmoIcon ammo={ammo.infinite} />,
					label: t('ammo_limited'),
					// start from one shot of the kind it had
					onSelect: () => switchFromMenu({ magazine: [ammo.infinite] }),
				}]}
			>
				<FontAwesomeIcon icon={faCaretDown} widthAuto />
			</ShotMenu>
		</Row>
	);
};

export default HoppiParam;
