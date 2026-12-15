import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import { faCircle } from '@fortawesome/free-regular-svg-icons';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { setEntityRadius } from '../store/levelSlice';
import NumberWithSlider from './NumberWithSlider';

type Props = {
	entityId: string;
	radius: number;
};

const RadiusParam: FunctionComponent<Props> = ({ entityId, radius }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();

	return (
		<NumberWithSlider
			icon={faCircle}
			label={t('param_radius')}
			value={radius}
			min={1}
			step={1}
			inputWidth={8}
			onChange={(nextRadius) => dispatch(setEntityRadius({ id: entityId, radius: nextRadius }))}
		/>
	);
};

export default RadiusParam;
