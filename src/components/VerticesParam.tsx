import React, { type FunctionComponent } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTrashAlt } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { removeVertices } from '../store/levelSlice';
import type { Vertex } from '../store/types';
import DangerButton from './DangerButton';

type Props = {
	vertices: Vertex[];
};

const VerticesParam: FunctionComponent<Props> = ({ vertices }) => {
	const vertexSelectionIds = useEditorSelector((state) => state.editor.vertexSelectionIds);
	const dispatch = useEditorDispatch();
	const selectedSet = new Set(vertexSelectionIds);

	return (
		<div>
			{vertices
				.map((vertex, i) => ({ vertex, i }))
				.filter(({ vertex }) => selectedSet.has(vertex.id))
				.map(({ vertex, i }) => (
					<DangerButton key={vertex.id} onClick={() => dispatch(removeVertices([vertex.id]))}>
						<FontAwesomeIcon icon={faTrashAlt} />
						&#32;
						Delete vertex #{i + 1} ({vertex.x},&nbsp;{vertex.y})
					</DangerButton>
				))}
		</div>
	);
};

export default VerticesParam;
