import { createSlice, type PayloadAction, type UnknownAction } from '@reduxjs/toolkit';

import { EditorMode } from '../types/editor';
import { BlockType } from '../types/entity';
import type IPoint from '../types/point';
import { Tool, type Material } from '../types/tool';
import { DEFAULT_VIEW_CENTER } from '../config';
import { isOpenPathAcceptable, placeInDrawing } from './geometry';
import type { PolygonEntity, RenderZone, SelectionBox, Vertex } from './types';
import {
	clearLevel,
	loadLevel,
	redo,
	removeEntities,
	replaceLevel,
	undo,
} from './levelSlice';

export type DraftSnapshot = { vertices: Vertex[]; anchorId: string };

export type DrawDraft = {
	/** the polygon being edited, or the id `entity` will get */
	entityId: string;
	/** a new polygon to add on commit (its vertices are ignored); null when editing an existing one */
	entity: PolygonEntity | null;
	vertices: Vertex[];
	/** the vertex the next point is inserted after (the last drawn one) */
	anchorId: string;
	/** a finish was refused because the shape is invalid: Escape again discards the drawing */
	discardArmed: boolean;
	/** the drawing before each placed point (most recent last), for undo while drawing */
	undoStack: DraftSnapshot[];
	/** what undo while drawing took back (most recent last) */
	redoStack: DraftSnapshot[];
};

/** What a drawing starts from (startDraft adds the rest) */
export type DraftSeed = Omit<DrawDraft, 'discardArmed' | 'undoStack' | 'redoStack'>;

export type EditorSliceState = {
	position: IPoint;
	scale: number;
	/** what the canvas is doing right now: follows from the tool, a drawing in progress, and a pan */
	mode: EditorMode;
	tool: Tool;
	/** what the next shape is made of (paint falls back to normal for circles: see materialFor) */
	material: Material;
	/** touch: taps add to the selection, a drag selects an area */
	selectSeveral: boolean;
	/** the rectangle or circle being dragged out (world positions, not snapped) */
	drawBox: SelectionBox | null;
	/** where on its edge the circle last drawn or resized has its handle: under the pointer (others have it on the right) */
	edgeHandle: { id: string; angle: number } | null;
	panning: boolean;
	gridCellSize: number;
	fontLoaded: boolean;
	renderZone: RenderZone;
	selectionIds: string[];
	vertexSelectionIds: string[];
	selectionBox: SelectionBox | null;
	/** The polygon being drawn (addVertex mode). It lives here, outside the level, until it's valid and committed. */
	draft: DrawDraft | null;
	/** a new drawing that undo emptied: redo brings it back (cleared by any level change) */
	abandonedDraft: (DrawDraft & { tool: Tool }) | null;
	/** Grid-snapped world position of the pointer while in an add mode (for the ghost preview), null when off-canvas */
	drawCursor: IPoint | null;
	/** How far the level last sent to the host's Test was moved (see normalizedEntities): positions it reports back are
	 * this far from the editor's */
	testOffset: IPoint;
};

export function createInitialEditorSliceState(gridCellSize = 60): EditorSliceState {
	const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
	const height = typeof window !== 'undefined' ? window.innerHeight : 720;
	return {
		position: { ...DEFAULT_VIEW_CENTER },
		scale: startScale(width, height),
		mode: EditorMode.select,
		tool: Tool.select,
		material: BlockType.normal,
		selectSeveral: false,
		drawBox: null,
		edgeHandle: null,
		panning: false,
		gridCellSize,
		fontLoaded: false,
		renderZone: { x: 0, y: 0, width, height },
		selectionIds: [],
		vertexSelectionIds: [],
		selectionBox: null,
		draft: null,
		abandonedDraft: null,
		drawCursor: null,
		testOffset: { x: 0, y: 0 },
	};
}

/** The mode of the tool itself, when neither drawing nor panning */
function toolMode(tool: Tool): EditorMode {
	return tool === Tool.select ? EditorMode.select : EditorMode.addBlock;
}

/** The level changed under the drawing (load, clear, the polygon removed): abandon it. */
function dropDraft(state: EditorSliceState): void {
	if (state.draft === null) return;
	state.draft = null;
	if (state.mode === EditorMode.addVertex) state.mode = toolMode(state.tool);
}

export const editorSlice = createSlice({
	name: 'editor',
	initialState: createInitialEditorSliceState(),
	reducers: {
		setPosition(state, action: PayloadAction<IPoint>) {
			state.position = action.payload;
		},
		setScale(state, action: PayloadAction<number>) {
			state.scale = action.payload;
		},
		/**
		 * Zooms by `factor` (clamped to [MIN_SCALE, MAX_SCALE]), keeping the world point under `screenPos` (canvas
		 * pixels) where it is, or the view centre without one.
		 */
		zoomBy(state, action: PayloadAction<number | { factor: number; screenPos: IPoint }>) {
			const { factor, screenPos } = typeof action.payload === 'number'
				? { factor: action.payload, screenPos: undefined }
				: action.payload;
			const scale = Math.min(Math.max(state.scale * factor, MIN_SCALE), MAX_SCALE);
			if (screenPos) {
				const before = screenToWorld(state, screenPos);
				const after = screenToWorld({ ...state, scale }, screenPos);
				state.position = {
					x: state.position.x + before.x - after.x,
					y: state.position.y + before.y - after.y,
				};
			}
			state.scale = scale;
		},
		setMode(state, action: PayloadAction<EditorMode>) {
			state.mode = action.payload;
			// pan is temporary (Space / middle click) and keeps the drawing; anything else abandons it
			// (finishDrawing commits it first when it can)
			if (action.payload === EditorMode.select || action.payload === EditorMode.addBlock) {
				state.draft = null;
			}
			if (action.payload === EditorMode.select) {
				state.drawCursor = null;
			}
		},
		/** Picks a tool; a drawing in progress is dropped (pickTool finishes it first) */
		setTool(state, action: PayloadAction<Tool>) {
			state.tool = action.payload;
			state.mode = toolMode(action.payload);
			state.draft = null;
			state.drawBox = null;
			state.drawCursor = null;
			state.selectSeveral = false;
		},
		/** After a pan: back to the drawing, or to the tool (which may have changed meanwhile) */
		restoreMode(state) {
			state.mode = state.draft ? EditorMode.addVertex : toolMode(state.tool);
		},
		setMaterial(state, action: PayloadAction<Material>) {
			state.material = action.payload;
		},
		setSelectSeveral(state, action: PayloadAction<boolean>) {
			state.selectSeveral = action.payload;
		},
		setDrawBox(state, action: PayloadAction<SelectionBox | null>) {
			state.drawBox = action.payload;
		},
		setEdgeHandle(state, action: PayloadAction<{ id: string; angle: number }>) {
			state.edgeHandle = action.payload;
		},
		startDraft(state, action: PayloadAction<DraftSeed>) {
			state.draft = { ...action.payload, discardArmed: false, undoStack: [], redoStack: [] };
			state.abandonedDraft = null;
		},
		/** Changes what the new polygon being drawn will be */
		setDraftEntity(state, action: PayloadAction<PolygonEntity>) {
			if (state.draft?.entity) state.draft.entity = action.payload;
		},
		/** Undo emptied a new drawing: end it, but keep it for redo. */
		abandonDraft(state) {
			state.abandonedDraft = state.draft && { ...state.draft, tool: state.tool };
			state.draft = null;
			if (state.mode === EditorMode.addVertex) state.mode = toolMode(state.tool);
		},
		restoreAbandonedDraft(state) {
			if (!state.abandonedDraft) return;
			const { tool, ...draft } = state.abandonedDraft;
			// the tool may have changed meanwhile
			state.tool = tool;
			state.draft = draft;
			state.abandonedDraft = null;
			state.mode = EditorMode.addVertex;
		},
		/** The level changed: an emptied drawing is stale (redo goes back to the level history). */
		forgetAbandonedDraft(state) {
			state.abandonedDraft = null;
		},
		endDraft(state) {
			state.draft = null;
		},
		/**
		 * Places a point after the anchor and makes it the anchor (merging a straight continuation, see
		 * placeInDrawing); refused if the open path would be invalid.
		 */
		draftPlace(state, action: PayloadAction<Vertex>) {
			const { draft } = state;
			if (!draft) return;
			const candidate = placeInDrawing(draft.vertices, draft.anchorId, action.payload);
			if (!candidate) return;
			draft.undoStack.push({ vertices: draft.vertices, anchorId: draft.anchorId });
			draft.redoStack = [];
			draft.vertices = candidate;
			draft.anchorId = action.payload.id;
			draft.discardArmed = false;
		},
		/** Puts back what the last undo while drawing took back. */
		draftRedo(state) {
			const { draft } = state;
			const next = draft?.redoStack.pop();
			if (!draft || !next) return;
			draft.undoStack.push({ vertices: draft.vertices, anchorId: draft.anchorId });
			draft.vertices = next.vertices;
			draft.anchorId = next.anchorId;
			draft.discardArmed = false;
		},
		draftSetAnchor(state, action: PayloadAction<string>) {
			const { draft } = state;
			if (!draft || !draft.vertices.some((v) => v.id === action.payload)) return;
			draft.anchorId = action.payload;
			draft.discardArmed = false;
		},
		/**
		 * Undo while drawing: back to the drawing before the last placed point. Without such history (just started
		 * extending an existing polygon) it removes the anchor vertex and steps the anchor back.
		 */
		draftPop(state) {
			const { draft } = state;
			if (!draft) return;
			const current: DraftSnapshot = { vertices: draft.vertices, anchorId: draft.anchorId };
			const previous = draft.undoStack.pop();
			if (previous) {
				draft.redoStack.push(current);
				draft.vertices = previous.vertices;
				draft.anchorId = previous.anchorId;
				draft.discardArmed = false;
				return;
			}
			const index = draft.vertices.findIndex((v) => v.id === draft.anchorId);
			if (index === -1) return;
			const remaining = draft.vertices.filter((_, i) => i !== index);
			const newAnchor = remaining[(index - 1 + remaining.length) % remaining.length];
			if (!newAnchor || !isOpenPathAcceptable(remaining, newAnchor.id)) return;
			draft.redoStack.push(current);
			draft.vertices = remaining;
			draft.anchorId = newAnchor.id;
			draft.discardArmed = false;
		},
		armDiscard(state) {
			if (state.draft) state.draft.discardArmed = true;
		},
		setDrawCursor(state, action: PayloadAction<IPoint | null>) {
			const prev = state.drawCursor;
			const next = action.payload;
			if (prev === next || (prev && next && prev.x === next.x && prev.y === next.y)) return;
			state.drawCursor = next === null ? null : { x: next.x, y: next.y };
		},
		setPanning(state, action: PayloadAction<boolean>) {
			state.panning = action.payload;
		},
		setGridCellSize(state, action: PayloadAction<number>) {
			state.gridCellSize = action.payload;
		},
		setTestOffset(state, action: PayloadAction<IPoint>) {
			state.testOffset = action.payload;
		},
		setFontLoaded(state) {
			state.fontLoaded = true;
		},
		setScreenSize(state, action: PayloadAction<RenderZone>) {
			state.renderZone = action.payload;
		},
		startSelectionBox(state, action: PayloadAction<IPoint>) {
			state.selectionBox = {
				start: { ...action.payload },
				end: { ...action.payload },
			};
		},
		updateSelectionBox(state, action: PayloadAction<IPoint>) {
			if (state.selectionBox === null) return;
			state.selectionBox.end = { ...action.payload };
		},
		endSelectionBox(state) {
			state.selectionBox = null;
		},
		setSelection(state, action: PayloadAction<string[]>) {
			state.vertexSelectionIds = [];
			state.selectionIds = Array.from(new Set(action.payload));
		},
		addToSelection(state, action: PayloadAction<string[]>) {
			const set = new Set(state.selectionIds);
			for (const id of action.payload) set.add(id);
			state.selectionIds = Array.from(set);
		},
		removeFromSelection(state, action: PayloadAction<{ entityId: string; vertexIds?: string[] }>) {
			state.selectionIds = state.selectionIds.filter((id) => id !== action.payload.entityId);
			if (action.payload.vertexIds && action.payload.vertexIds.length > 0) {
				const vSet = new Set(action.payload.vertexIds);
				state.vertexSelectionIds = state.vertexSelectionIds.filter((id) => !vSet.has(id));
			}
		},
		setVertexSelection(state, action: PayloadAction<{ entityIds: string[]; vertexIds: string[] }>) {
			const eSet = new Set(state.selectionIds);
			for (const id of action.payload.entityIds) eSet.add(id);
			state.selectionIds = Array.from(eSet);
			state.vertexSelectionIds = Array.from(new Set(action.payload.vertexIds));
		},
		addVertexToSelection(state, action: PayloadAction<{ entityId: string; vertexId: string }>) {
			if (!state.selectionIds.includes(action.payload.entityId)) {
				state.selectionIds.push(action.payload.entityId);
			}
			if (!state.vertexSelectionIds.includes(action.payload.vertexId)) {
				state.vertexSelectionIds.push(action.payload.vertexId);
			}
		},
		removeVertexFromSelection(state, action: PayloadAction<string>) {
			state.vertexSelectionIds = state.vertexSelectionIds.filter((id) => id !== action.payload);
		},
		pruneSelection(state, action: PayloadAction<{ validEntityIds: string[]; validVertexIds: string[] }>) {
			const validE = new Set(action.payload.validEntityIds);
			const validV = new Set(action.payload.validVertexIds);
			state.selectionIds = state.selectionIds.filter((id) => validE.has(id));
			state.vertexSelectionIds = state.vertexSelectionIds.filter((id) => validV.has(id));
		},
	},
	extraReducers: (builder) => {
		builder
			.addCase(removeEntities, (state, action) => {
				const removed = new Set(action.payload);
				if (state.draft && removed.has(state.draft.entityId)) dropDraft(state);
				state.selectionIds = state.selectionIds.filter((id) => !removed.has(id));
			})
			.addCase(clearLevel, (state) => {
				dropDraft(state);
				state.selectionIds = [];
				state.vertexSelectionIds = [];
				state.position = { x: 0, y: 0 };
			})
			.addCase(loadLevel, (state) => {
				dropDraft(state);
				state.selectionIds = [];
				state.vertexSelectionIds = [];
			})
			.addCase(replaceLevel, (state) => {
				dropDraft(state);
				state.selectionIds = [];
				state.vertexSelectionIds = [];
			})
			.addCase(undo, (state) => {
				state.selectionBox = null;
			})
			.addCase(redo, (state) => {
				state.selectionBox = null;
			});
	},
});

export const {
	setPosition,
	setScale,
	zoomBy,
	setMode,
	setDrawCursor,
	startDraft,
	setDraftEntity,
	endDraft,
	forgetAbandonedDraft,
	draftPlace,
	draftSetAnchor,
	draftPop,
	draftRedo,
	abandonDraft,
	restoreAbandonedDraft,
	armDiscard,
	setTool,
	restoreMode,
	setMaterial,
	setSelectSeveral,
	setDrawBox,
	setEdgeHandle,
	setPanning,
	setGridCellSize,
	setFontLoaded,
	setTestOffset,
	setScreenSize,
	startSelectionBox,
	updateSelectionBox,
	endSelectionBox,
	setSelection,
	addToSelection,
	removeFromSelection,
	setVertexSelection,
	addVertexToSelection,
	removeVertexFromSelection,
	pruneSelection,
} = editorSlice.actions;

/** The zoom range: far enough out to see a big level, in enough to place points precisely */
export const MIN_SCALE = 0.05;
export const MAX_SCALE = 20;

/** The zoom the editor starts at: what the game shows on a screen this size (its minimum zoom included) */
export function startScale(width: number, height: number): number {
	const GOLDEN_RATIO = (1 + Math.sqrt(5)) / 2;
	/** the game's view: a golden rectangle this wide fits the screen */
	const GAME_VIEW_WIDTH = 1200;
	const scale = width / height > GOLDEN_RATIO ? (height / GAME_VIEW_WIDTH) * GOLDEN_RATIO : width / GAME_VIEW_WIDTH;
	return Math.max(0.5, scale);
}

export function getCameraPos(renderZone: RenderZone): IPoint {
	return {
		x: Math.round(renderZone.width / 2),
		y: Math.round(renderZone.height / 2),
	};
}

export function screenToWorld(editor: Pick<EditorSliceState, 'position' | 'scale' | 'renderZone'>, screenPos: IPoint): IPoint {
	const cameraPos = getCameraPos(editor.renderZone);
	return {
		x: editor.position.x + (screenPos.x - cameraPos.x) * (1 / editor.scale),
		y: editor.position.y + (screenPos.y - cameraPos.y) * (1 / editor.scale),
	};
}

export function worldToScreen(editor: Pick<EditorSliceState, 'position' | 'scale' | 'renderZone'>, worldPos: IPoint): IPoint {
	const cameraPos = getCameraPos(editor.renderZone);
	return {
		x: cameraPos.x + (worldPos.x - editor.position.x) * editor.scale,
		y: cameraPos.y + (worldPos.y - editor.position.y) * editor.scale,
	};
}

export function getGlobalCursor(mode: EditorMode, panning: boolean, placementBlocked = false): string {
	switch (mode) {
		case EditorMode.pan:
			return panning ? 'grabbing' : 'grab';
		case EditorMode.addBlock:
		case EditorMode.addVertex:
			return placementBlocked ? 'not-allowed' : 'crosshair';
		default:
			return 'auto';
	}
}

/** "Select several" adds to a selection: it ends when nothing is selected any more, however that came about */
function editorReducer(state: EditorSliceState | undefined, action: UnknownAction): EditorSliceState {
	const next = editorSlice.reducer(state, action);
	return next.selectSeveral && next.selectionIds.length === 0 ? { ...next, selectSeveral: false } : next;
}

export default editorReducer;
