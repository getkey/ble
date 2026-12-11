import React, { type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faReply } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { setDoorRightFacing } from '../store/levelSlice';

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
		<label>
			<FontAwesomeIcon icon={faReply} />
			&#32;
			{t('param_flip_horizontally')}
			&#32;
			<input type="checkbox" checked={rightFacing} onChange={onToggleFacing} />
		</label>
	);
};

export default TextureMirroringParam;
