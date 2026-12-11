import React, { type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { magazineToString } from '../store/geometry';
import { setHoppiMagazineString } from '../store/levelSlice';
import type { AmmoType } from '../types/entity';

const Input = styled.input`
	width: 10ex;
`;

type Props = {
	entityId: string;
	magazine: AmmoType[];
};

const FiniteMagazineParam: FunctionComponent<Props> = ({ entityId, magazine }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();

	const onChangeMagazine = (ev: ChangeEvent<HTMLInputElement>): void => {
		// we must cancel the potential previous invalid state
		// https://developer.mozilla.org/en-US/docs/Web/API/HTMLObjectElement/setCustomValidity
		ev.target.setCustomValidity('');

		const valid = ev.target.checkValidity();

		if (valid) {
			dispatch(setHoppiMagazineString({ id: entityId, str: ev.target.value }));
		} else {
			ev.target.setCustomValidity(t('magazine_validation'));
			ev.target.reportValidity();
		}
	};

	return (
		<Input type="text" pattern="^[bBgGeE]*$" value={magazineToString(magazine)} onChange={onChangeMagazine} />
	);
};

export default FiniteMagazineParam;
