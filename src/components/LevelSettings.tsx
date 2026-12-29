import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';

import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { useUndoGroupHandlers } from '../hooks/useUndoGroupHandlers';
import { selectLevel } from '../store/index';
import { orderStarTimings, set2StarsTime, set3StarsTime } from '../store/levelSlice';
import { MAX_TIMING } from '../utils/level';
import Dialog from './Dialog';
import NumberInput from './NumberInput';
import { FieldRow, fieldCss } from './ui';

const SecondsInput = styled(NumberInput)`
	${fieldCss}
	width: 11ex;
	margin-inline-end: 6px;
`;

/** The star times, in seconds */
const LevelSettings: FunctionComponent<{ onClose: () => void }> = ({ onClose }) => {
	const { t } = useTranslation();
	const [two, three] = useEditorSelector((state) => selectLevel(state).timings);
	const dispatch = useEditorDispatch();
	const undoGroup = useUndoGroupHandlers();

	const stars = [
		{ key: '3stars', sign: '★★★', ms: three, set: set3StarsTime, tooltip: t('three_stars_tooltip', { seconds: three / 1000 }) },
		{ key: '2stars', sign: '★★', ms: two, set: set2StarsTime, tooltip: t('two_stars_tooltip', { seconds: two / 1000 }) },
	] as const;

	return (
		<Dialog title={t('level_settings')} onClose={onClose}>
			{stars.map(({ key, sign, ms, set, tooltip }) => (
				<FieldRow key={key} title={tooltip}>
					<span role="img" aria-label={tooltip}>{sign}</span>
					<span>
						<SecondsInput
							min={0}
							max={MAX_TIMING / 1000}
							step={0.001}
							value={ms / 1000}
							onChange={(seconds) => dispatch(set(seconds * 1000))}
							onFocus={undoGroup.onFocus}
							onBlur={() => {
								// in the same undo step as the typing
								dispatch(orderStarTimings(key));
								undoGroup.onBlur();
							}}
							required
						/>
						{t('secs')}
					</span>
				</FieldRow>
			))}
		</Dialog>
	);
};

export default LevelSettings;
