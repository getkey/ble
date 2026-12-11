import React, { type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';

import { ammoLabelKeys } from '../aliases';
import { useEditorDispatch } from '../hooks/useEditorStore';
import { setHoppiInfiniteAmmo } from '../store/levelSlice';
import { AmmoType } from '../types/entity';

type Props = {
	entityId: string;
	infiniteAmmo: AmmoType;
};

const InfiniteMagazineParam: FunctionComponent<Props> = ({ entityId, infiniteAmmo }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();

	const onInfiniteAmmoChange = (ev: ChangeEvent<HTMLSelectElement>): void => {
		dispatch(setHoppiInfiniteAmmo({ id: entityId, ammo: ev.target.value as AmmoType }));
	};

	return (
		<select value={infiniteAmmo} onChange={onInfiniteAmmoChange}>
			{Object.values(AmmoType).filter((ammo) => ammo !== AmmoType.empty).map((ammo) => (
				<option value={ammo} key={ammo}>{t(ammoLabelKeys[ammo])}</option>
			))}
		</select>
	);
};

export default InfiniteMagazineParam;
