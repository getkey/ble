import React, { type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBomb } from '@fortawesome/free-solid-svg-icons';
import styled from '@emotion/styled';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { isFiniteHoppiParams, isInfiniteHoppiParams } from '../store/geometry';
import { setHoppiMode } from '../store/levelSlice';
import type { HoppiEntity } from '../store/types';
import FiniteMagazineParam from './FiniteMagazineParam';
import InfiniteMagazineParam from './InfiniteMagazineParam';

const Container = styled.div`
	display: flex;
	align-items: center;
`;

type Props = {
	hoppi: HoppiEntity;
};

const HoppiParam: FunctionComponent<Props> = ({ hoppi }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();
	const mode = isInfiniteHoppiParams(hoppi.params) ? 'infinite' : 'finite';

	const onChangeHoppiType = (ev: ChangeEvent<HTMLSelectElement>): void => {
		if (ev.target.value === 'infinite' || ev.target.value === 'finite') {
			dispatch(setHoppiMode({ id: hoppi.id, mode: ev.target.value }));
		}
	};

	return (
		<Container>
			<FontAwesomeIcon icon={faBomb} />
			<select value={mode} onChange={onChangeHoppiType}>
				<option value="infinite">{t('ammo_mode_infinite')}</option>
				<option value="finite">{t('ammo_mode_finite')}</option>
			</select>
			{isInfiniteHoppiParams(hoppi.params) && (
				<InfiniteMagazineParam entityId={hoppi.id} infiniteAmmo={hoppi.params.infiniteAmmo} />
			)}
			{isFiniteHoppiParams(hoppi.params) && (
				<FiniteMagazineParam entityId={hoppi.id} magazine={hoppi.params.magazine} />
			)}
		</Container>
	);
};

export default HoppiParam;
