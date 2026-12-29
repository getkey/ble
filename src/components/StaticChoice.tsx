import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { setEntitiesStatic } from '../store/levelSlice';
import Choice, { SegmentGroup, SegmentItem } from './Choice';

type Props = {
	ids: string[];
	/** null: some are, some aren't */
	isStatic: boolean | null;
};

/** Fixed | Loose */
const StaticChoice: FunctionComponent<Props> = ({ ids, isStatic }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();
	return (
		<Choice<'fixed' | 'loose'>
			label={t('movement')}
			options={[
				{ value: 'fixed', label: t('fixed'), title: t('fixed_tooltip') },
				{ value: 'loose', label: t('loose'), title: t('loose_tooltip') },
			]}
			value={isStatic === null ? null : isStatic ? 'fixed' : 'loose'}
			onChange={(next) => dispatch(setEntitiesStatic({ ids, isStatic: next === 'fixed' }))}
			Group={SegmentGroup}
			Item={SegmentItem}
		/>
	);
};

export default StaticChoice;
