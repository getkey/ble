import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import { DEG_TO_RAD, RAD_TO_DEG } from 'pixi.js';
import { faRulerCombined } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { setEntityAngle } from '../store/levelSlice';
import NumberWithSlider from './NumberWithSlider';

type Props = {
	entityId: string;
	angle: number;
};

const AngleParam: FunctionComponent<Props> = ({ entityId, angle }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();

	return (
		<NumberWithSlider
			icon={faRulerCombined}
			label={t('param_angle')}
			// remove floating point inaccuracies (30° is stored as 29.999…°: flooring showed 29)
			value={Math.round(angle * RAD_TO_DEG)}
			min={-180}
			max={180}
			step={1}
			onChange={(degrees) => dispatch(setEntityAngle({ id: entityId, angle: degrees * DEG_TO_RAD }))}
		/>
	);
};

export default AngleParam;
