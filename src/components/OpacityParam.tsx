import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import { faDroplet } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { setEntityOpacity } from '../store/levelSlice';
import NumberWithSlider from './NumberWithSlider';

type Props = {
	entityId: string;
	opacity: number;
};

const OpacityParam: FunctionComponent<Props> = ({ entityId, opacity }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();

	return (
		<NumberWithSlider
			icon={faDroplet}
			label={t('param_opacity')}
			value={opacity}
			min={0}
			max={1}
			step={0.01}
			onChange={(nextOpacity) => dispatch(setEntityOpacity({ id: entityId, opacity: nextOpacity }))}
		/>
	);
};

export default OpacityParam;
