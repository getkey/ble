import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTrashAlt } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { removeVerticesChecked } from '../store/index';
import type { Vertex } from '../store/types';
import DangerButton from './DangerButton';

type Props = {
	vertices: Vertex[];
};

const VerticesParam: FunctionComponent<Props> = ({ vertices }) => {
	const { t } = useTranslation();
	const vertexSelectionIds = useEditorSelector((state) => state.editor.vertexSelectionIds);
	const dispatch = useEditorDispatch();
	const selectedSet = new Set(vertexSelectionIds);

	return (
		<div>
			{vertices
				.map((vertex, i) => ({ vertex, i }))
				.filter(({ vertex }) => selectedSet.has(vertex.id))
				.map(({ vertex, i }) => (
					<DangerButton key={vertex.id} onClick={() => dispatch(removeVerticesChecked([vertex.id]))}>
						<FontAwesomeIcon icon={faTrashAlt} />
						&#32;
						{t('delete_vertex', { index: i + 1, x: vertex.x, y: vertex.y })}
					</DangerButton>
				))}
		</div>
	);
};

export default VerticesParam;
