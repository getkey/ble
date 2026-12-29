import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';

import { ammoLabelKeys } from '../aliases';
import { useEditorDispatch } from '../hooks/useEditorStore';
import { hoppiAmmo, type HoppiAmmo } from '../store/geometry';
import { setHoppiAmmo } from '../store/levelSlice';
import type { HoppiEntity } from '../store/types';
import { AmmoType } from '../types/entity';
import AmmoIcon from './AmmoIcon';
import Choice, { SegmentGroup, SegmentItem } from './Choice';
import MagazineParam from './MagazineParam';
import { theme } from './ui';

// the bomb and grenade have colours of their own, which don't show on the cyan of the other choices
const AmmoItem = styled(SegmentItem)`
	&:has(:checked) {
		background: ${theme.panel};
		color: ${theme.text};
		box-shadow: inset 0 0 0 1px ${theme.primary};
	}
`;

type Props = {
	hoppi: HoppiEntity;
};

/** Hoppi's ammo: infinite of one kind, or the shots one by one */
const HoppiParam: FunctionComponent<Props> = ({ hoppi }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();
	const ammo = hoppiAmmo(hoppi.params);
	const infinite = 'infinite' in ammo;
	// switching between infinite and limited keeps the kind (of the first real shot)
	const kind = infinite ? ammo.infinite : ammo.magazine.find((shot) => shot !== AmmoType.empty) ?? AmmoType.bullet;

	const setAmmo = (next: HoppiAmmo): void => {
		dispatch(setHoppiAmmo({ id: hoppi.id, ammo: next }));
	};

	return (
		<>
			<Choice<'infinite' | 'limited'>
				label={t('ammo')}
				options={[
					{ value: 'infinite', label: t('ammo_infinite') },
					{ value: 'limited', label: t('ammo_limited') },
				]}
				value={infinite ? 'infinite' : 'limited'}
				onChange={(next) => setAmmo(next === 'infinite' ? { infinite: kind } : { magazine: [kind] })}
				Group={SegmentGroup}
				Item={SegmentItem}
			/>
			{infinite ? (
				<Choice<AmmoType>
					label={t('ammo_infinite')}
					options={[AmmoType.bullet, AmmoType.grenade].map((value) => ({
						value,
						label: t(ammoLabelKeys[value]),
						content: (
							<>
								<AmmoIcon ammo={value} />
								{t(ammoLabelKeys[value])}
							</>
						),
					}))}
					value={kind}
					onChange={(next) => setAmmo({ infinite: next })}
					Group={SegmentGroup}
					Item={AmmoItem}
				/>
			) : <MagazineParam entityId={hoppi.id} magazine={ammo.magazine} />}
		</>
	);
};

export default HoppiParam;
