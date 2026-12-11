import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { EditorMode } from '../types/editor';
import { AddType } from '../types/entity';
import type IPoint from '../types/point';
import type { RenderZone, SelectionBox } from './types';
import {
	clearLevel,
	loadLevel,
	redo,
	removeEntities,
	removeVertices,
	replaceLevel,
	undo,
} from './levelSlice';

export type EditorSliceState = {
	position: IPoint;
	scale: number;
	mode: EditorMode;
	addType: AddType;
	panning: boolean;
	gridCellSize: number;
	fontLoaded: boolean;
	renderZone: RenderZone;
	selectionIds: string[];
	vertexSelectionIds: string[];
	selectionBox: SelectionBox | null;
};

export function createInitialEditorSliceState(gridCellSize = 60): EditorSliceState {
	const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
	const height = typeof window !== 'undefined' ? window.innerHeight : 720;
	return {
		position: { x: 400, y: 600 },
		scale: 1,
		mode: EditorMode.select,
		addType: AddType.normalBlock,
		panning: false,
		gridCellSize,
		fontLoaded: false,
		renderZone: { x: 0, y: 0, width, height },
		selectionIds: [],
		vertexSelectionIds: [],
		selectionBox: null,
	};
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
		zoomBy(state, action: PayloadAction<number>) {
			state.scale *= action.payload;
		},
		setMode(state, action: PayloadAction<EditorMode>) {
			state.mode = action.payload;
		},
		setAddType(state, action: PayloadAction<AddType>) {
			state.addType = action.payload;
		},
		setPanning(state, action: PayloadAction<boolean>) {
			state.panning = action.payload;
		},
		setGridCellSize(state, action: PayloadAction<number>) {
			state.gridCellSize = action.payload;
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
		clearSelection(state) {
			state.selectionIds = [];
			state.vertexSelectionIds = [];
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
		clearVertexSelection(state) {
			state.vertexSelectionIds = [];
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
				state.selectionIds = state.selectionIds.filter((id) => !removed.has(id));
			})
			.addCase(removeVertices, (state, action) => {
				const removed = new Set(action.payload);
				state.vertexSelectionIds = state.vertexSelectionIds.filter((id) => !removed.has(id));
			})
			.addCase(clearLevel, (state) => {
				state.selectionIds = [];
				state.vertexSelectionIds = [];
				state.position = { x: 0, y: 0 };
			})
			.addCase(loadLevel, (state) => {
				state.selectionIds = [];
				state.vertexSelectionIds = [];
			})
			.addCase(replaceLevel, (state) => {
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
	setAddType,
	setPanning,
	setGridCellSize,
	setFontLoaded,
	setScreenSize,
	startSelectionBox,
	updateSelectionBox,
	endSelectionBox,
	setSelection,
	addToSelection,
	removeFromSelection,
	clearSelection,
	setVertexSelection,
	addVertexToSelection,
	removeVertexFromSelection,
	clearVertexSelection,
	pruneSelection,
} = editorSlice.actions;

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

export function getGlobalCursor(mode: EditorMode, panning: boolean): string {
	switch (mode) {
		case EditorMode.pan:
			return panning ? 'grabbing' : 'grab';
		case EditorMode.addBlock:
		case EditorMode.addVertex:
			return 'crosshair';
		default:
			return 'auto';
	}
}

export default editorSlice.reducer;
