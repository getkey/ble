import { useCallback, useEffect, useRef } from 'react';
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
	setDrawCursor,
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
	editorRedo,
	editorUndo,
	finishDrawing,
	pasteFromClipboard,
	placeVertexAt,
	removeLastDrawnVertex,
	startEditingPolygon,
	removeVerticesChecked,
	selectAndCleanEntities,
	selectLevel,
	selectSelectedEntities,
} from '../store/index';
import {
	mergeRedundantVertices,
	moveEntities,
	moveVertices,
	removeEntities,
	startUndoGroup,
	stopUndoGroup,
} from '../store/levelSlice';
import { EditorMode } from '../types/editor';
import { isShortcut } from '../utils/event';
import { snapBoxToGrid, snapToGrid } from '../utils/geom';
import { cancelDrag, isDragging, startDrag } from './dragTracker';
import { useEditorStore } from './useEditorStore';

const DOUBLE_CLICK_MS = 400;
/** A mouse wheel notch (~100 px) zooms by ~10% */
const WHEEL_ZOOM_PER_PIXEL = 0.001;
const ARROW_DIRECTIONS: Partial<Record<string, { x: number; y: number }>> = {
	ArrowLeft: { x: -1, y: 0 },
	ArrowRight: { x: 1, y: 0 },
	ArrowUp: { x: 0, y: -1 },
	ArrowDown: { x: 0, y: 1 },
};
const DOUBLE_CLICK_DISTANCE = 6; // screen pixels
/** + and - zoom by this factor around the view centre (in then out comes back to the same zoom) */
const KEY_ZOOM_STEP = 1.2;

function isAddMode(mode: EditorMode): boolean {
	return mode === EditorMode.addBlock || mode === EditorMode.addVertex;
}

function isEditableTarget(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	const tag = target.tagName;
	return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Whether a document-wide shortcut must leave this key or clipboard event alone: typing in a field, or an event
 * from elsewhere in the page when the editor is embedded in a host app (nothing focused is the editor's)
 */
function ignoresShortcuts(target: EventTarget | null): boolean {
	if (isEditableTarget(target)) return true;
	if (!(target instanceof Element) || target === document.body || target === document.documentElement) return false;
	return target.closest('.ble-editor') === null;
}

/** Space activates a focused button, link or menu item: it mustn't also switch to pan */
function activatedBySpace(target: EventTarget | null): boolean {
	return target instanceof Element && target.closest('button, a[href], [role="button"], [role="menuitem"]') !== null;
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
			const { renderZone } = store.getState().editor;
			if (rect.x === renderZone.x && rect.y === renderZone.y && rect.width === renderZone.width && rect.height === renderZone.height) {
				return;
			}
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
		// embedded in a page that scrolls, the canvas moves without resizing: pointer positions use where it is
		window.addEventListener('scroll', updateSize, { capture: true, passive: true });

		const onWheel = (ev: WheelEvent) => {
			ev.preventDefault();
			// proportional to how far the wheel turned (a trackpad sends many small steps, a mouse notch ~100 px)
			const pixels = ev.deltaY * (ev.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : ev.deltaMode === WheelEvent.DOM_DELTA_PAGE ? 400 : 1);
			const rect = canvas.getBoundingClientRect();
			store.dispatch(zoomBy({
				factor: Math.exp(-pixels * WHEEL_ZOOM_PER_PIXEL),
				// the point under the pointer stays under it
				screenPos: { x: ev.clientX - rect.x, y: ev.clientY - rect.y },
			}));
		};

		const onCanvasPointerDown = (ev: PointerEvent) => {
			canvas.focus({ preventScroll: true });

			const isMiddle = ev.button === 1;
			if (isMiddle) {
				// on Windows middle-click is for multidirectional scroll
				ev.preventDefault();
			}
			const { editor } = store.getState();
			if (!isMiddle && editor.mode !== EditorMode.pan) return;
			if (isDragging(store)) return;

			const start = { x: ev.clientX, y: ev.clientY };
			const pivot = { ...editor.position };
			const oldMode = editor.mode;

			const started = startDrag(store, ev.pointerId, {
				onMove: (moveEv) => {
					const { scale } = store.getState().editor;
					const nextX = pivot.x + (start.x - moveEv.clientX) * (1 / scale);
					const nextY = pivot.y + (start.y - moveEv.clientY) * (1 / scale);
					store.dispatch(setPosition({ x: nextX, y: nextY }));
				},
				onEnd: () => {
					// already in pan mode (the Pan tool, or Space held: its keyup restores the mode, maybe before
					// this pointerup): leave the mode alone, or a released Space would leave the editor stuck in pan
					if (oldMode !== EditorMode.pan) store.dispatch(setMode(oldMode));
					store.dispatch(setPanning(false));
				},
			});
			if (!started) return;
			store.dispatch(setPanning(true));
			store.dispatch(setMode(EditorMode.pan));
		};

		// two fingers: pinch to zoom, move both to pan (whatever the mode)
		const touches = new Map<number, { x: number; y: number }>();
		const touchPos = (ev: PointerEvent) => {
			const rect = canvas.getBoundingClientRect();
			return { x: ev.clientX - rect.x, y: ev.clientY - rect.y };
		};
		const onTouchDown = (ev: PointerEvent) => {
			if (ev.pointerType !== 'touch') return;
			touches.set(ev.pointerId, touchPos(ev));
			if (touches.size !== 2) return;
			// the first finger's drag (moving a shape, a selection box) gives way to the gesture
			cancelDrag(store);
			const ids = [...touches.keys()];
			const gesture = () => {
				const [a, b] = ids.map((id) => touches.get(id)!);
				return { mid: { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 }, distance: Math.hypot(a!.x - b!.x, a!.y - b!.y) };
			};
			let previous = gesture();
			startDrag(store, ids, {
				onMove: (moveEv) => {
					touches.set(moveEv.pointerId, touchPos(moveEv));
					const next = gesture();
					const { scale, position } = store.getState().editor;
					store.dispatch(setPosition({
						x: position.x - (next.mid.x - previous.mid.x) / scale,
						y: position.y - (next.mid.y - previous.mid.y) / scale,
					}));
					if (previous.distance > 0 && next.distance > 0) {
						store.dispatch(zoomBy({ factor: next.distance / previous.distance, screenPos: next.mid }));
					}
					previous = next;
				},
				onEnd: () => {},
			});
		};
		const onTouchMove = (ev: PointerEvent) => {
			if (touches.has(ev.pointerId)) touches.set(ev.pointerId, touchPos(ev));
		};
		const onTouchUp = (ev: PointerEvent) => {
			touches.delete(ev.pointerId);
		};

		const onCanvasKeyDown = (ev: KeyboardEvent) => {
			const { editor } = store.getState();

			if (ev.key === 'Enter' || ev.key === 'Escape') {
				if (editor.mode === EditorMode.addVertex) {
					ev.preventDefault();
					// a second Escape after a refused finish discards the drawing
					store.dispatch(finishDrawing({ discard: ev.key === 'Escape' && editor.draft?.discardArmed === true }));
				} else if (editor.mode === EditorMode.addBlock) {
					ev.preventDefault();
					store.dispatch(setMode(EditorMode.select));
				} else if (ev.key === 'Escape' && editor.mode === EditorMode.select && !isDragging(store)) {
					ev.preventDefault();
					store.dispatch(selectAndCleanEntities([]));
				}
				return;
			}

			// arrow keys move the selection by a grid cell (a pixel without a grid, or with Alt)
			const arrow = ARROW_DIRECTIONS[ev.key];
			if (arrow) {
				if (editor.mode !== EditorMode.select || editor.selectionIds.length === 0 || isDragging(store)) return;
				ev.preventDefault();
				const step = ev.altKey || editor.gridCellSize <= 0 ? 1 : editor.gridCellSize;
				// in visual directions: ← is left in Arabic too, the level isn't mirrored
				store.dispatch(moveEntities({ ids: editor.selectionIds, dx: arrow.x * step, dy: arrow.y * step }));
				return;
			}

			if (ev.key !== 'Backspace' && ev.key !== 'Delete') return;
			ev.preventDefault();
			if (isDragging(store)) return;
			if (editor.mode === EditorMode.addVertex) {
				// undo the last drawn point, keep drawing
				store.dispatch(removeLastDrawnVertex());
				return;
			}
			if (editor.vertexSelectionIds.length > 0) {
				store.dispatch(removeVerticesChecked(editor.vertexSelectionIds));
			} else if (editor.selectionIds.length > 0) {
				store.dispatch(removeEntities(editor.selectionIds));
			}
			store.dispatch(setMode(EditorMode.select));
		};

		// grid-snapped pointer position for the placement preview
		const onCanvasPointerMove = (ev: PointerEvent) => {
			const { editor } = store.getState();
			if (!isAddMode(editor.mode)) {
				if (editor.drawCursor !== null) store.dispatch(setDrawCursor(null));
				return;
			}
			const posInWorld = screenToWorld(editor, {
				x: ev.clientX - editor.renderZone.x,
				y: ev.clientY - editor.renderZone.y,
			});
			store.dispatch(setDrawCursor(snapToGrid(posInWorld, editor.gridCellSize)));
		};
		const onCanvasPointerLeave = () => {
			if (store.getState().editor.drawCursor !== null) store.dispatch(setDrawCursor(null));
		};

		canvas.addEventListener('wheel', onWheel, { passive: false });
		canvas.addEventListener('pointerdown', onCanvasPointerDown);
		canvas.addEventListener('pointerdown', onTouchDown);
		document.addEventListener('pointermove', onTouchMove);
		document.addEventListener('pointerup', onTouchUp);
		document.addEventListener('pointercancel', onTouchUp);
		canvas.addEventListener('keydown', onCanvasKeyDown);
		canvas.addEventListener('pointermove', onCanvasPointerMove);
		canvas.addEventListener('pointerleave', onCanvasPointerLeave);

		return () => {
			cancelDrag(store);
			resizeObserver.disconnect();
			window.removeEventListener('resize', updateSize);
			window.removeEventListener('scroll', updateSize, { capture: true });
			canvas.removeEventListener('wheel', onWheel);
			canvas.removeEventListener('pointerdown', onCanvasPointerDown);
			canvas.removeEventListener('pointerdown', onTouchDown);
			document.removeEventListener('pointermove', onTouchMove);
			document.removeEventListener('pointerup', onTouchUp);
			document.removeEventListener('pointercancel', onTouchUp);
			canvas.removeEventListener('keydown', onCanvasKeyDown);
			canvas.removeEventListener('pointermove', onCanvasPointerMove);
			canvas.removeEventListener('pointerleave', onCanvasPointerLeave);
		};
	}, [canvas, store]);

	// Global document/window shortcuts: Space pan, Ctrl/Cmd+Z undo/redo, Ctrl/Cmd+A select all, copy/cut/paste
	useEffect(() => {
		let spaceOldMode: EditorMode | null = null;

		const onKeyDown = (ev: KeyboardEvent) => {
			if (ignoresShortcuts(ev.target)) return;

			if (ev.key === ' ') {
				if (activatedBySpace(ev.target)) return;
				ev.preventDefault();
				if (spaceOldMode === null) {
					spaceOldMode = store.getState().editor.mode;
					store.dispatch(setMode(EditorMode.pan));
				}
				return;
			}

			if (ev.code === 'KeyZ' && isShortcut(ev)) {
				ev.preventDefault();
				// in the middle of a drag, undo would split it into one undo step per frame
				if (isDragging(store)) return;
				store.dispatch(ev.shiftKey ? editorRedo() : editorUndo());
				return;
			}

			// Ctrl/Cmd with + and - is the browser's own zoom
			if (!ev.ctrlKey && !ev.metaKey && !ev.altKey && (ev.key === '+' || ev.key === '=' || ev.key === '-')) {
				ev.preventDefault();
				store.dispatch(zoomBy(ev.key === '-' ? 1 / KEY_ZOOM_STEP : KEY_ZOOM_STEP));
				return;
			}

			if (ev.code === 'KeyA' && isShortcut(ev)) {
				ev.preventDefault();
				const entities = selectLevel(store.getState()).entities;
				store.dispatch(addToSelection(entities.map((e) => e.id)));
			}
		};

		const releaseSpace = () => {
			if (spaceOldMode === null) return;
			const restore = spaceOldMode;
			spaceOldMode = null;
			store.dispatch(setMode(restore));
		};
		const onKeyUp = (ev: KeyboardEvent) => {
			if (ev.key === ' ') releaseSpace();
		};
		// the keyup never comes if the window loses focus while Space is held
		const onBlur = () => releaseSpace();

		const onCopy = (ev: ClipboardEvent) => {
			if (ignoresShortcuts(ev.target)) return;
			if (store.getState().editor.selectionIds.length > 0) {
				store.dispatch(copySelection());
			}
		};

		const onCut = (ev: ClipboardEvent) => {
			if (ignoresShortcuts(ev.target) || isDragging(store)) return;
			if (store.getState().editor.selectionIds.length > 0) {
				store.dispatch(cutSelection());
			}
		};

		const onPaste = (ev: ClipboardEvent) => {
			if (ignoresShortcuts(ev.target)) return;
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
		window.addEventListener('blur', onBlur);
		window.addEventListener('copy', onCopy);
		window.addEventListener('cut', onCut);
		window.addEventListener('paste', onPaste);

		return () => {
			document.removeEventListener('keydown', onKeyDown);
			document.removeEventListener('keyup', onKeyUp);
			window.removeEventListener('blur', onBlur);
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
	const lastEntityDown = useRef<{ entityId: string; time: number; x: number; y: number } | null>(null);

	/** Add-mode click at a world position (snapped to the grid unless `exactPos` is given). Returns false if not in an add mode. */
	const placeAt = useCallback((ev: FederatedPointerEvent, exactPos?: { x: number; y: number }): boolean => {
		const { editor } = store.getState();
		if (!isAddMode(editor.mode)) return false;
		if (ev.button !== 0 && ev.pointerType !== 'touch') return true;
		const pos = exactPos ?? snapToGrid(
			screenToWorld(editor, { x: ev.global.x, y: ev.global.y }),
			editor.gridCellSize,
		);
		if (editor.mode === EditorMode.addBlock) {
			store.dispatch(createEntityAt(pos));
		} else {
			store.dispatch(placeVertexAt(pos));
		}
		return true;
	}, [store]);

	const onEntityPointerDown = useCallback((entityId: string, ev: FederatedPointerEvent) => {
		if (ev.pointerType === 'mouse' && ev.button === 1) return;
		// a second finger is for the pinch / two-finger pan, not for placing or selecting
		if (!ev.isPrimary) return;
		// another finger while dragging
		if (isDragging(store)) return;
		const { editor } = store.getState();
		if (isAddMode(editor.mode)) {
			// clicking on a shape (e.g. inside the one being drawn) places a point like clicking the background
			ev.stopPropagation();
			placeAt(ev);
			return;
		}
		if (editor.mode !== EditorMode.select) return;

		ev.stopPropagation();

		const entities = selectLevel(store.getState()).entities;
		const entity = entities.find((e) => e.id === entityId);
		if (!entity) return;

		// double click on a polygon: edit its vertices
		const now = performance.now();
		const clientPos = { x: ev.global.x + editor.renderZone.x, y: ev.global.y + editor.renderZone.y };
		const last = lastEntityDown.current;
		lastEntityDown.current = { entityId, time: now, ...clientPos };
		if (
			isPolygonEntity(entity) && !isShortcut(ev) && last?.entityId === entityId
			&& now - last.time < DOUBLE_CLICK_MS
			&& Math.hypot(clientPos.x - last.x, clientPos.y - last.y) < DOUBLE_CLICK_DISTANCE
		) {
			lastEntityDown.current = null;
			store.dispatch(startEditingPolygon(entityId, screenToWorld(editor, { x: ev.global.x, y: ev.global.y })));
			return;
		}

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

		if (startDrag(store, ev.pointerId, { onMove, onEnd: () => store.dispatch(stopUndoGroup()) })) {
			store.dispatch(startUndoGroup());
		}
	}, [store, placeAt]);

	const onVertexPointerDown = useCallback((entityId: string, vertexId: string, ev: FederatedPointerEvent) => {
		if (ev.pointerType === 'mouse' && ev.button === 1) return;
		// a second finger is for the pinch / two-finger pan, not for placing or selecting
		if (!ev.isPrimary) return;
		if (isDragging(store)) return;
		const { editor } = store.getState();
		if (isAddMode(editor.mode)) {
			// on the drawn polygon: first vertex closes it, another one becomes the anchor;
			// on another polygon: places a point exactly on that vertex
			ev.stopPropagation();
			const { draft } = store.getState().editor;
			const entity = selectLevel(store.getState()).entities.find((e) => e.id === entityId);
			const vertex = draft?.vertices.find((v) => v.id === vertexId)
				?? (entity && isPolygonEntity(entity) ? entity.params.vertices.find((v) => v.id === vertexId) : undefined);
			placeAt(ev, vertex ? { x: vertex.x, y: vertex.y } : undefined);
			return;
		}
		if (editor.mode !== EditorMode.select) return;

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

		const onEnd = () => {
			const state = store.getState();
			const selectedVertices = new Set(state.editor.vertexSelectionIds);
			selectedVertices.add(vertexId);
			const touchedIds = selectLevel(state).entities
				.filter((e) => isPolygonEntity(e) && e.params.vertices.some((v) => selectedVertices.has(v.id)))
				.map((e) => e.id);
			store.dispatch(mergeRedundantVertices({
				entityIds: touchedIds.length > 0 ? touchedIds : [entityId],
				protectedIds: [...selectedVertices],
			}));
			store.dispatch(stopUndoGroup());
		};

		if (startDrag(store, ev.pointerId, { onMove, onEnd })) {
			store.dispatch(startUndoGroup());
		}
	}, [store, placeAt]);

	const onBackgroundPointerDown = useCallback((ev: FederatedPointerEvent) => {
		if (ev.pointerType === 'mouse' && ev.button === 1) return;
		// a second finger is for the pinch / two-finger pan, not for placing or selecting
		if (!ev.isPrimary) return;
		if (isDragging(store)) return;

		if (placeAt(ev)) return;

		const { editor } = store.getState();
		if (editor.mode !== EditorMode.select) return;

		const startWorld = screenToWorld(editor, { x: ev.global.x, y: ev.global.y });

		const finish = (shortcut: boolean) => {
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
				cancelDrag(store);
				return;
			}
			const posInWorld = screenToWorld(state.editor, {
				x: moveEv.clientX - state.editor.renderZone.x,
				y: moveEv.clientY - state.editor.renderZone.y,
			});
			store.dispatch(updateSelectionBox(posInWorld));
		};

		const onEnd = (upEv: PointerEvent | null) => {
			// cancelled (a second finger, the mode changed, the editor closed): selects nothing
			if (upEv === null) store.dispatch(endSelectionBox());
			else finish(isShortcut(upEv));
		};
		if (startDrag(store, ev.pointerId, { onMove, onEnd })) {
			store.dispatch(startSelectionBox(startWorld));
		}
	}, [store, placeAt]);

	// closing the editor in the middle of a drag (embedded in the game): don't leave listeners or an undo group behind
	useEffect(() => () => cancelDrag(store), [store]);

	return {
		onEntityPointerDown,
		onVertexPointerDown,
		onBackgroundPointerDown,
	};
}
