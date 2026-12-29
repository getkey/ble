import React, { type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { setDoorRightFacing } from '../store/levelSlice';
import { Checkbox, FieldRow } from './ui';

type Props = {
	entityId: string;
	rightFacing: boolean;
};

const TextureMirroringParam: FunctionComponent<Props> = ({ entityId, rightFacing }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();

	const onToggleFacing = (ev: ChangeEvent<HTMLInputElement>): void => {
		dispatch(setDoorRightFacing({ id: entityId, rightFacing: ev.target.checked }));
	};

	return (
		<FieldRow>
			{t('param_flip_horizontally')}
			<Checkbox type="checkbox" checked={rightFacing} onChange={onToggleFacing} />
		</FieldRow>
	);
};

export default TextureMirroringParam;
