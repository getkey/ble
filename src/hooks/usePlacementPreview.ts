import { createSelector } from '@reduxjs/toolkit';

import { computePlacement, draftOrPending, selectDrawTarget, type EditorRootState, type Placement } from '../store/index';
import type { Vertex } from '../store/types';
import { EditorMode } from '../types/editor';
import type IPoint from '../types/point';
import { useEditorSelector } from './useEditorStore';

export type PlacementPreview = {
	mode: EditorMode;
	cursor: IPoint;
	/** the drawing's vertices (empty in addBlock mode) */
	vertices: ReadonlyArray<Vertex>;
	/** the vertex the next point goes after */
	anchorId: string | null;
	placement: Placement;
	/** the click would be refused */
	blocked: boolean;
};

/** Memoized for the whole store: the camera (for the cursor) and the ghost (DrawPreview) share one computation. */
const selectPlacementPreview = createSelector(
	[
		(state: EditorRootState) => state.editor.mode,
		(state: EditorRootState) => state.editor.drawCursor,
		(state: EditorRootState) => state.editor.draft,
		(state: EditorRootState) => state.editor.vertexSelectionIds,
		selectDrawTarget,
	],
	(mode, cursor, draft, vertexSelectionIds, target): PlacementPreview | null => {
		if (cursor === null) return null;
		if (mode === EditorMode.addBlock) {
			return { mode, cursor, vertices: [], anchorId: null, placement: { kind: 'none' }, blocked: false };
		}
		if (mode !== EditorMode.addVertex) return null;
		const drawing = draftOrPending(draft, target, vertexSelectionIds);
		const placement = computePlacement(drawing, cursor);
		const blocked = placement.kind === 'blocked' || (placement.kind === 'close' && !placement.closable);
		return { mode, cursor, vertices: drawing?.vertices ?? [], anchorId: drawing?.anchorId ?? null, placement, blocked };
	},
);

/** What the next add-mode click would do at the (grid-snapped) pointer, or null when there's nothing to preview. */
export function usePlacementPreview(): PlacementPreview | null {
	return useEditorSelector(selectPlacementPreview);
}
