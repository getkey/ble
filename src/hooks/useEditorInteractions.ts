import { useCallback, useEffect } from 'react';
import type { FederatedPointerEvent } from 'pixi.js';
import {
	Box,
	pointInCircle,
	pointInPolygon,
	testPolygonCircle,
	testPolygonPolygon,
	Vector,
} from 'sat';

import {
	addToSelection,
	addVertexToSelection,
	endSelectionBox,
	removeFromSelection,
	removeVertexFromSelection,
	screenToWorld,
	setMode,
	setPanning,
	setPosition,
	setScreenSize,
	setVertexSelection,
	startSelectionBox,
	updateSelectionBox,
	zoomBy,
} from '../store/editorSlice';
import {
	entityAsSat,
	isPolygonEntity,
	selectionAsAabb,
	selectionBoxAsSat,
} from '../store/geometry';
import {
	copySelection,
	createEntityAt,
	cutSelection,
	pasteFromClipboard,
	selectAndCleanEntities,
	selectCanRedo,
	selectCanUndo,
	selectLevel,
	selectSelectedEntities,
} from '../store/index';
import {
	addVertex,
	cleanSuperposedVertices,
	moveEntities,
	moveVertices,
	redo,
	removeEntities,
	removeVertices,
	startUndoGroup,
	stopUndoGroup,
	undo,
} from '../store/levelSlice';
import { EditorMode } from '../types/editor';
import { isShortcut } from '../utils/event';
import { snapBoxToGrid, snapToGrid } from '../utils/geom';
import { useEditorStore } from './useEditorStore';

function isEditableTarget(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	const tag = target.tagName;
	return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Attaches canvas and window/document keyboard, wheel, pan, resize, clipboard, and undo/redo
 * listeners for the editor, cleaning everything up on unmount.
 */
export function useEditorInteractions(canvas: HTMLCanvasElement | null): void {
	const store = useEditorStore();

	// Canvas-scoped listeners: wheel zoom, middle-click / pan-mode drag, Backspace/Delete, ResizeObserver
	useEffect(() => {
		if (!canvas) return;
		canvas.tabIndex = 0;

		const updateSize = () => {
			const rect = canvas.getBoundingClientRect();
			store.dispatch(setScreenSize({
				x: rect.x,
				y: rect.y,
				width: rect.width,
				height: rect.height,
			}));
		};
		updateSize();

		const resizeObserver = new ResizeObserver(updateSize);
		resizeObserver.observe(canvas);
		window.addEventListener('resize', updateSize);

		const onWheel = (ev: WheelEvent) => {
			ev.preventDefault();
			// read https://github.com/facebook/react/pull/505#issuecomment-31300604 before touching this line
			const factor = 1 + -0.1 * Math.sign(ev.deltaY);
			store.dispatch(zoomBy(factor));
		};

		let activePanCleanup: (() => void) | null = null;

		const onCanvasPointerDown = (ev: PointerEvent) => {
			canvas.focus({ preventScroll: true });

			const isMiddle = ev.button === 1;
			if (isMiddle) {
				// on Windows middle-click is for multidirectional scroll
				ev.preventDefault();
			}
			const { editor } = store.getState();
			if (!isMiddle && editor.mode !== EditorMode.pan) return;

			activePanCleanup?.();

			const start = { x: ev.clientX, y: ev.clientY };
			const pivot = { ...editor.position };
			const oldMode = editor.mode;

			store.dispatch(setPanning(true));
			store.dispatch(setMode(EditorMode.pan));

			const onMove = (moveEv: PointerEvent) => {
				const { scale } = store.getState().editor;
				const nextX = pivot.x + (start.x - moveEv.clientX) * (1 / scale);
				const nextY = pivot.y + (start.y - moveEv.clientY) * (1 / scale);
				store.dispatch(setPosition({ x: nextX, y: nextY }));
			};

			const finish = () => {
				document.removeEventListener('pointermove', onMove);
				document.removeEventListener('pointerup', finish);
				document.removeEventListener('pointercancel', finish);
				activePanCleanup = null;
				store.dispatch(setMode(oldMode));
				store.dispatch(setPanning(false));
			};

			document.addEventListener('pointermove', onMove);
			document.addEventListener('pointerup', finish);
			document.addEventListener('pointercancel', finish);
			activePanCleanup = finish;
		};

		const onCanvasKeyDown = (ev: KeyboardEvent) => {
			if (ev.key !== 'Backspace' && ev.key !== 'Delete') return;
			ev.preventDefault();
			const { editor } = store.getState();
			if (editor.vertexSelectionIds.length > 0) {
				store.dispatch(removeVertices(editor.vertexSelectionIds));
			} else if (editor.selectionIds.length > 0) {
				store.dispatch(removeEntities(editor.selectionIds));
			}
			store.dispatch(setMode(EditorMode.select));
		};

		canvas.addEventListener('wheel', onWheel, { passive: false });
		canvas.addEventListener('pointerdown', onCanvasPointerDown);
		canvas.addEventListener('keydown', onCanvasKeyDown);

		return () => {
			activePanCleanup?.();
			resizeObserver.disconnect();
			window.removeEventListener('resize', updateSize);
			canvas.removeEventListener('wheel', onWheel);
			canvas.removeEventListener('pointerdown', onCanvasPointerDown);
			canvas.removeEventListener('keydown', onCanvasKeyDown);
		};
	}, [canvas, store]);

	// Global document/window shortcuts: Space pan, Ctrl/Cmd+Z undo/redo, Ctrl/Cmd+A select all, copy/cut/paste
	useEffect(() => {
		let spaceOldMode: EditorMode | null = null;

		const onKeyDown = (ev: KeyboardEvent) => {
			if (isEditableTarget(ev.target)) return;

			if (ev.key === ' ') {
				ev.preventDefault();
				if (spaceOldMode === null) {
					spaceOldMode = store.getState().editor.mode;
					store.dispatch(setMode(EditorMode.pan));
				}
				return;
			}

			if (ev.code === 'KeyZ' && isShortcut(ev)) {
				ev.preventDefault();
				const state = store.getState();
				if (ev.shiftKey) {
					if (selectCanRedo(state)) store.dispatch(redo());
				} else if (selectCanUndo(state)) {
					store.dispatch(undo());
				}
				return;
			}

			if (ev.code === 'KeyA' && isShortcut(ev)) {
				ev.preventDefault();
				const entities = selectLevel(store.getState()).entities;
				store.dispatch(addToSelection(entities.map((e) => e.id)));
			}
		};

		const onKeyUp = (ev: KeyboardEvent) => {
			if (spaceOldMode !== null && ev.key === ' ') {
				const restore = spaceOldMode;
				spaceOldMode = null;
				store.dispatch(setMode(restore));
			}
		};

		const onCopy = (ev: ClipboardEvent) => {
			if (isEditableTarget(ev.target)) return;
			if (store.getState().editor.selectionIds.length > 0) {
				store.dispatch(copySelection());
			}
		};

		const onCut = (ev: ClipboardEvent) => {
			if (isEditableTarget(ev.target)) return;
			if (store.getState().editor.selectionIds.length > 0) {
				store.dispatch(cutSelection());
			}
		};

		const onPaste = (ev: ClipboardEvent) => {
			if (isEditableTarget(ev.target)) return;
			if (!ev.clipboardData) return;
			Array.from(ev.clipboardData.items)
				.filter(({ type }) => type === 'text/plain')
				.forEach((item) => {
					item.getAsString((clipboardContent) => {
						store.dispatch(pasteFromClipboard(clipboardContent));
					});
				});
		};

		document.addEventListener('keydown', onKeyDown);
		document.addEventListener('keyup', onKeyUp);
		window.addEventListener('copy', onCopy);
		window.addEventListener('cut', onCut);
		window.addEventListener('paste', onPaste);

		return () => {
			document.removeEventListener('keydown', onKeyDown);
			document.removeEventListener('keyup', onKeyUp);
			window.removeEventListener('copy', onCopy);
			window.removeEventListener('cut', onCut);
			window.removeEventListener('paste', onPaste);
		};
	}, [store]);
}

/**
 * Returns stable Pixi pointerdown handlers for entities, vertices, and the grid background.
 */
export function useCanvasPointerHandlers() {
	const store = useEditorStore();

	const onEntityPointerDown = useCallback((entityId: string, ev: FederatedPointerEvent) => {
		const { editor } = store.getState();
		if (editor.mode !== EditorMode.select) return;
		if (ev.pointerType === 'mouse' && ev.button === 1) return;

		ev.stopPropagation();

		const entities = selectLevel(store.getState()).entities;
		const entity = entities.find((e) => e.id === entityId);
		if (!entity) return;

		// Selection update
		if (isShortcut(ev)) {
			if (editor.selectionIds.includes(entityId)) {
				const vertexIds = isPolygonEntity(entity) ? entity.params.vertices.map((v) => v.id) : undefined;
				store.dispatch(removeFromSelection({ entityId, vertexIds }));
			} else {
				store.dispatch(addToSelection([entityId]));
			}
		} else if (!editor.selectionIds.includes(entityId)) {
			store.dispatch(selectAndCleanEntities([entityId]));
		}

		// Drag selected entities
		let prev = new Vector(
			ev.global.x + editor.renderZone.x,
			ev.global.y + editor.renderZone.y,
		);
		let acc = new Vector(0, 0);

		store.dispatch(startUndoGroup());

		const onMove = (moveEv: PointerEvent) => {
			const curr = new Vector(moveEv.clientX, moveEv.clientY);
			const rawDelta = curr.clone().sub(prev);
			prev = curr;
			if (rawDelta.len2() === 0) return;

			const state = store.getState();
			const selected = selectSelectedEntities(state);
			const aabb = selectionAsAabb(selected);
			if (!aabb) return;

			const scaledDelta = rawDelta.scale(1 / state.editor.scale);
			const totalDelta = acc.clone().add(scaledDelta);

			const displacement = snapBoxToGrid(
				new Box(
					aabb.pos.clone().add(totalDelta),
					aabb.w,
					aabb.h,
				),
				state.editor.gridCellSize,
			);

			store.dispatch(moveEntities({
				ids: state.editor.selectionIds,
				dx: totalDelta.x + displacement.x,
				dy: totalDelta.y + displacement.y,
			}));

			acc = displacement.reverse();
		};

		const onUp = () => {
			document.removeEventListener('pointermove', onMove);
			document.removeEventListener('pointerup', onUp);
			document.removeEventListener('pointercancel', onUp);
			store.dispatch(stopUndoGroup());
		};

		document.addEventListener('pointermove', onMove);
		document.addEventListener('pointerup', onUp);
		document.addEventListener('pointercancel', onUp);
	}, [store]);

	const onVertexPointerDown = useCallback((entityId: string, vertexId: string, ev: FederatedPointerEvent) => {
		const { editor } = store.getState();
		if (editor.mode !== EditorMode.select) return;
		if (ev.pointerType === 'mouse' && ev.button === 1) return;

		ev.stopPropagation();

		if (isShortcut(ev)) {
			if (editor.vertexSelectionIds.includes(vertexId)) {
				store.dispatch(removeVertexFromSelection(vertexId));
			} else {
				store.dispatch(addVertexToSelection({ entityId, vertexId }));
			}
		} else if (!editor.vertexSelectionIds.includes(vertexId)) {
			store.dispatch(setVertexSelection({ entityIds: [entityId], vertexIds: [vertexId] }));
		}

		store.dispatch(startUndoGroup());

		const onMove = (moveEv: PointerEvent) => {
			const state = store.getState();
			const pos = {
				x: moveEv.clientX - state.editor.renderZone.x,
				y: moveEv.clientY - state.editor.renderZone.y,
			};
			const posInWorld = screenToWorld(state.editor, pos);
			const snappedPos = snapToGrid(posInWorld, state.editor.gridCellSize);

			store.dispatch(moveVertices({
				primaryId: vertexId,
				primaryPos: snappedPos,
				otherIds: state.editor.vertexSelectionIds,
			}));
		};

		const onUp = () => {
			document.removeEventListener('pointermove', onMove);
			document.removeEventListener('pointerup', onUp);
			document.removeEventListener('pointercancel', onUp);
			const state = store.getState();
			store.dispatch(cleanSuperposedVertices({
				entityId,
				protectedIds: state.editor.vertexSelectionIds,
			}));
			store.dispatch(stopUndoGroup());
		};

		document.addEventListener('pointermove', onMove);
		document.addEventListener('pointerup', onUp);
		document.addEventListener('pointercancel', onUp);
	}, [store]);

	const onBackgroundPointerDown = useCallback((ev: FederatedPointerEvent) => {
		if (ev.pointerType === 'mouse' && ev.button === 1) return;

		const { editor } = store.getState();

		if (editor.mode === EditorMode.addBlock || editor.mode === EditorMode.addVertex) {
			if (ev.button !== 0 && ev.pointerType !== 'touch') return;
			const posInWorld = snapToGrid(
				screenToWorld(editor, { x: ev.global.x, y: ev.global.y }),
				editor.gridCellSize,
			);
			if (editor.mode === EditorMode.addBlock) {
				store.dispatch(createEntityAt(posInWorld));
			} else if (editor.selectionIds.length === 1) {
				store.dispatch(addVertex({ entityId: editor.selectionIds[0]!, pos: posInWorld }));
			}
			return;
		}

		if (editor.mode !== EditorMode.select) return;

		const startWorld = screenToWorld(editor, { x: ev.global.x, y: ev.global.y });
		store.dispatch(startSelectionBox(startWorld));

		const finish = (shortcut: boolean) => {
			document.removeEventListener('pointermove', onMove);
			document.removeEventListener('pointerup', onUp);
			document.removeEventListener('pointercancel', onCancel);

			const state = store.getState();
			const boxSat = selectionBoxAsSat(state.editor.selectionBox);
			if (boxSat) {
				const entities = selectLevel(state).entities;
				const matchedIds = entities
					.filter((entity) => {
						const satShape = entityAsSat(entity);
						if (satShape.kind === 'circle') {
							return boxSat instanceof Vector
								? pointInCircle(boxSat, satShape.circle)
								: testPolygonCircle(boxSat, satShape.circle);
						}
						return satShape.polygons.some((polygon) =>
							boxSat instanceof Vector
								? pointInPolygon(boxSat, polygon)
								: testPolygonPolygon(boxSat, polygon),
						);
					})
					.map((e) => e.id);

				if (shortcut) {
					store.dispatch(addToSelection(matchedIds));
				} else {
					store.dispatch(selectAndCleanEntities(matchedIds));
				}
			}
			store.dispatch(endSelectionBox());
		};

		const onMove = (moveEv: PointerEvent) => {
			const state = store.getState();
			if (state.editor.mode !== EditorMode.select) {
				finish(false);
				return;
			}
			const posInWorld = screenToWorld(state.editor, {
				x: moveEv.clientX - state.editor.renderZone.x,
				y: moveEv.clientY - state.editor.renderZone.y,
			});
			store.dispatch(updateSelectionBox(posInWorld));
		};

		const onUp = (upEv: PointerEvent) => finish(isShortcut(upEv));
		const onCancel = () => finish(false);

		document.addEventListener('pointermove', onMove);
		document.addEventListener('pointerup', onUp);
		document.addEventListener('pointercancel', onCancel);
	}, [store]);

	return {
		onEntityPointerDown,
		onVertexPointerDown,
		onBackgroundPointerDown,
	};
}
