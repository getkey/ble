import { useCallback, useEffect, useRef } from 'react';
import type { FederatedPointerEvent } from 'pixi.js';
import { nanoid } from 'nanoid';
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
	restoreMode,
	screenToWorld,
	setDrawBox,
	setDrawCursor,
	setMode,
	setPanning,
	setPosition,
	setScreenSize,
	setSelection,
	setTool,
	setVertexSelection,
	startSelectionBox,
	updateSelectionBox,
	zoomBy,
	type EditorSliceState,
} from '../store/editorSlice';
import {
	entityAsAabb,
	entityAsSat,
	isPolygonEntity,
	selectionAsAabb,
	selectionBoxAsSat,
} from '../store/geometry';
import {
	addShape,
	copySelection,
	createEntityAt,
	cutSelection,
	editorRedo,
	editorUndo,
	finishDrawing,
	moveCircleEdge,
	pasteFromClipboard,
	pickTool,
	placeVertexAt,
	removeLastDrawnVertex,
	removeVerticesChecked,
	selectAll,
	selectAndCleanEntities,
	selectLevel,
	selectSelectedEntities,
	startEditingPolygon,
	type EditorRootState,
	type EditorStore,
} from '../store/index';
import {
	insertVertex,
	mergeRedundantVertices,
	moveEntities,
	moveVertices,
	removeEntities,
	startUndoGroup,
	stopUndoGroup,
} from '../store/levelSlice';
import type { EditorEntity } from '../store/types';
import { EditorMode } from '../types/editor';
import type IPoint from '../types/point';
import { Tool, toolHasMaterial } from '../types/tool';
import { isAdditive, isShortcut } from '../utils/event';
import { snapBoxToGrid, snapToGrid } from '../utils/geom';
import { cornerRadius } from '../components/look';
import { cancelDrag, isDragging, startDrag } from './dragTracker';
import { cornersOf, handlesOf, nearestCorner, nearestHandle, reachInside, toolForKey, type Corner, type Handle } from './touch';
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

/** Moving less than this (screen pixels) is still a click, or a tap */
const CLICK_DISTANCE = 4;
const TAP_DISTANCE = 8;
/** Two taps this close are a double tap: fingers land less precisely than a mouse */
const DOUBLE_TAP_DISTANCE = 24;
/** How far from a corner a finger still takes it */
const TOUCH_CORNER_DISTANCE = 22;

function isAddMode(mode: EditorMode): boolean {
	return mode === EditorMode.addBlock || mode === EditorMode.addVertex;
}

/** Input types that take no typing: letters and Delete aren't for them */
const NOT_TYPED = new Set(['radio', 'checkbox', 'button', 'range', 'color', 'file', 'submit', 'reset']);

function isEditableTarget(target: EventTarget | null): boolean {
	if (target instanceof HTMLInputElement) return !NOT_TYPED.has(target.type);
	if (!(target instanceof HTMLElement)) return false;
	return target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable;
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

function activatedByEnter(target: EventTarget | null): boolean {
	return target instanceof Element && target.closest('button, a[href], [role="button"], [role="menuitem"]') !== null;
}

/** Space activates a focused button, link, menu item or choice: it mustn't also switch to pan */
function activatedBySpace(target: EventTarget | null): boolean {
	if (target instanceof HTMLInputElement) return !(target.type === 'range' || (target.type === 'radio' && target.checked));
	return activatedByEnter(target);
}

/** An open menu or dialog has the keyboard */
function inPopup(target: EventTarget | null): boolean {
	return target instanceof Element && target.closest('dialog, [role="menu"]') !== null;
}

type ScreenPoint = { clientX: number; clientY: number };

function toWorld(editor: EditorSliceState, { clientX, clientY }: ScreenPoint): IPoint {
	return screenToWorld(editor, { x: clientX - editor.renderZone.x, y: clientY - editor.renderZone.y });
}

/** Moves the view with the pointer, from where it was at `start` */
function followPan(store: EditorStore, start: ScreenPoint): (ev: ScreenPoint) => void {
	const pivot = store.getState().editor.position;
	return (ev) => {
		const { scale } = store.getState().editor;
		store.dispatch(setPosition({
			x: pivot.x + (start.clientX - ev.clientX) / scale,
			y: pivot.y + (start.clientY - ev.clientY) / scale,
		}));
	};
}

/**
 * The handle a finger takes among those of the selected shapes, `pressedId` being the object right under it. With a
 * tool that draws, the next grid cell has to stay free for the next shape.
 */
function handleUnderFinger(state: EditorRootState, point: IPoint, pressedId: string | undefined): Handle | null {
	const { scale, tool, gridCellSize } = state.editor;
	const pressed = pressedId === undefined ? undefined : selectLevel(state).entities.find((e) => e.id === pressedId);
	let reach = TOUCH_CORNER_DISTANCE / scale;
	if (pressed) reach = reachInside(entityAsAabb(pressed), reach);
	else if (tool !== Tool.select && gridCellSize > 0) reach = reachInside({ w: gridCellSize, h: gridCellSize }, reach);
	return nearestHandle(handlesOf(selectSelectedEntities(state), state.editor), point, reach);
}

/** The corner a finger at `point` means while drawing: one within reach, unless the grid has a nearer point */
function cornerUnderFinger(editor: EditorSliceState, shapes: ReturnType<typeof cornersOf>, point: IPoint): Corner | null {
	const corner = nearestCorner(shapes, point, TOUCH_CORNER_DISTANCE / editor.scale);
	if (!corner || editor.gridCellSize <= 0) return corner;
	const snapped = snapToGrid(point, editor.gridCellSize);
	return corner.distance > Math.hypot(snapped.x - point.x, snapped.y - point.y) ? null : corner;
}

/**
 * Where a corner or object lands when placed at the pointer: on the grid, except that with the Shape tool, an existing
 * corner under a mouse or near a finger means exactly that corner, also when it's off the grid.
 */
function placementPoint(store: EditorStore, ev: ScreenPoint & { pointerType: string }): IPoint {
	const state = store.getState();
	const { editor } = state;
	const point = toWorld(editor, ev);
	if (editor.tool === Tool.shape || editor.draft) {
		const { draft } = editor;
		const shapes = cornersOf(selectLevel(state).entities.filter((entity) => entity.id !== draft?.entityId));
		if (draft) shapes.push({ entityId: draft.entityId, vertices: draft.vertices });
		const corner = ev.pointerType === 'touch'
			? cornerUnderFinger(editor, shapes, point)
			: nearestCorner(shapes, point, cornerRadius / editor.scale);
		if (corner) return { x: corner.vertex.x, y: corner.vertex.y };
	}
	return snapToGrid(point, editor.gridCellSize);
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
			const { mode } = store.getState().editor;
			if (!isMiddle && mode !== EditorMode.pan) return;
			if (isDragging(store)) return;

			const started = startDrag(store, ev.pointerId, {
				onMove: followPan(store, ev),
				onEnd: () => {
					// already in pan mode: Space is held, and its keyup restores the mode, maybe before this pointerup
					if (mode !== EditorMode.pan) store.dispatch(restoreMode());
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
			store.dispatch(setDrawCursor(null));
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

			if (ev.key === 'Enter') {
				if (editor.mode === EditorMode.addVertex) {
					ev.preventDefault();
					store.dispatch(finishDrawing());
				} else if (editor.mode === EditorMode.addBlock && !isDragging(store)) {
					ev.preventDefault();
					store.dispatch(setTool(Tool.select));
				}
				return;
			}

			// arrow keys move the selection by a grid cell (a pixel without a grid, or with Alt)
			const arrow = ARROW_DIRECTIONS[ev.key];
			if (arrow) {
				if (editor.draft || editor.selectionIds.length === 0 || isDragging(store)) return;
				ev.preventDefault();
				const step = ev.altKey || editor.gridCellSize <= 0 ? 1 : editor.gridCellSize;
				// in visual directions: ← is left in Arabic too, the level isn't mirrored
				store.dispatch(moveEntities({ ids: editor.selectionIds, dx: arrow.x * step, dy: arrow.y * step }));
			}
		};

		// grid-snapped pointer position for the placement preview
		const onCanvasPointerMove = (ev: PointerEvent) => {
			const { editor } = store.getState();
			if (!isAddMode(editor.mode)) {
				if (editor.drawCursor !== null) store.dispatch(setDrawCursor(null));
				return;
			}
			// a pinch isn't placing anything
			if (ev.pointerType === 'touch' && touches.size > 1) return;
			store.dispatch(setDrawCursor(placementPoint(store, ev)));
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

	// Global document/window shortcuts: Space pan, Escape, Delete, letters for the tools, Ctrl/Cmd+Z undo/redo, Ctrl/Cmd+A select all, copy/cut/paste
	useEffect(() => {
		let spaceHeld = false;

		/** Escape goes back one step: the drawing, the tool, the selection */
		const onEscape = (): void => {
			const { editor } = store.getState();
			if (isDragging(store)) {
				// a block, circle or area being dragged out: give it up
				if (editor.drawBox || editor.selectionBox) cancelDrag(store);
			} else if (editor.mode === EditorMode.addVertex) {
				// a second Escape after a refused finish discards the drawing
				store.dispatch(finishDrawing({ discard: editor.draft?.discardArmed === true }));
			} else if (editor.mode === EditorMode.addBlock) {
				store.dispatch(setTool(Tool.select));
			} else if (editor.mode === EditorMode.select) {
				store.dispatch(selectAndCleanEntities([]));
			}
		};

		const onDelete = (): void => {
			if (isDragging(store)) return;
			// a slider may have the focus: this is a step of its own
			store.dispatch(stopUndoGroup());
			const { editor } = store.getState();
			if (editor.mode === EditorMode.addVertex) {
				// undo the last drawn point, keep drawing
				store.dispatch(removeLastDrawnVertex());
			} else if (editor.vertexSelectionIds.length > 0) {
				store.dispatch(removeVerticesChecked(editor.vertexSelectionIds));
			} else if (editor.selectionIds.length > 0) {
				store.dispatch(removeEntities(editor.selectionIds));
			}
		};

		const onKeyDown = (ev: KeyboardEvent) => {
			if (ev.defaultPrevented || ignoresShortcuts(ev.target) || inPopup(ev.target)) return;

			if (ev.key === ' ') {
				if (activatedBySpace(ev.target)) return;
				ev.preventDefault();
				// in the middle of a drag, only once that's over (the key repeats while it's held)
				if (!spaceHeld && !isDragging(store)) {
					spaceHeld = true;
					store.dispatch(setMode(EditorMode.pan));
				}
				return;
			}

			if (ev.key === 'Escape') {
				ev.preventDefault();
				onEscape();
				return;
			}
			if (ev.key === 'Enter') {
				// also right after picking a material; a focused button clicks itself
				if (store.getState().editor.mode !== EditorMode.addVertex || activatedByEnter(ev.target)) return;
				ev.preventDefault();
				store.dispatch(finishDrawing());
				return;
			}
			if (ev.key === 'Backspace' || ev.key === 'Delete') {
				ev.preventDefault();
				onDelete();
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
				if (!isDragging(store)) store.dispatch(selectAll());
				return;
			}

			if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat || spaceHeld || isDragging(store)) return;
			const tool = toolForKey(ev);
			if (tool === null) return;
			ev.preventDefault();
			store.dispatch(pickTool(tool));
		};

		const releaseSpace = () => {
			if (!spaceHeld) return;
			spaceHeld = false;
			store.dispatch(restoreMode());
		};
		const onKeyUp = (ev: KeyboardEvent) => {
			if (ev.key === ' ') releaseSpace();
		};
		// the keyup never comes if the window loses focus while Space is held
		const onBlur = () => releaseSpace();

		const onCopy = (ev: ClipboardEvent) => {
			if (ignoresShortcuts(ev.target) || inPopup(ev.target)) return;
			if (store.getState().editor.selectionIds.length > 0) {
				store.dispatch(copySelection());
			}
		};

		const onCut = (ev: ClipboardEvent) => {
			if (ignoresShortcuts(ev.target) || inPopup(ev.target) || isDragging(store)) return;
			if (store.getState().editor.selectionIds.length > 0) {
				store.dispatch(stopUndoGroup());
				store.dispatch(cutSelection());
			}
		};

		const onPaste = (ev: ClipboardEvent) => {
			if (ignoresShortcuts(ev.target) || inPopup(ev.target)) return;
			if (!ev.clipboardData) return;
			store.dispatch(stopUndoGroup());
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
			releaseSpace();
		};
	}, [store]);
}

type Hit = {
	entityId: string;
	/** pressed on this handle of it */
	handle?: Handle;
};

/** The pointer that was pressed, in the page's pixels */
type Press = ScreenPoint & { pointerId: number; pointerType: string; button: number; additive: boolean };

type PressHandlers = {
	/** it moved further than a click does (called before the first onMove) */
	onDragStart?: () => void;
	onMove?: (ev: PointerEvent) => void;
	/** a drag ended; null when it was cancelled */
	onDragEnd?: (ev: PointerEvent | null) => void;
	/** released where it was pressed */
	onClick?: (ev: PointerEvent) => void;
};

/** Follows a press that is a click or a drag depending on how far it goes */
function followPress(store: EditorStore, press: Press, handlers: PressHandlers): void {
	const threshold = press.pointerType === 'touch' ? TAP_DISTANCE : CLICK_DISTANCE;
	let dragging = false;
	startDrag(store, press.pointerId, {
		onMove: (ev) => {
			if (!dragging) {
				if (Math.hypot(ev.clientX - press.clientX, ev.clientY - press.clientY) < threshold) return;
				dragging = true;
				handlers.onDragStart?.();
			}
			handlers.onMove?.(ev);
		},
		onEnd: (ev) => {
			if (dragging) handlers.onDragEnd?.(ev);
			else if (ev) handlers.onClick?.(ev);
		},
	});
}

/** Moves the selected objects along with the pointer, keeping the selection's box on the grid */
function moveSelection(store: EditorStore, start: ScreenPoint): PressHandlers {
	let prev = new Vector(start.clientX, start.clientY);
	let acc = new Vector(0, 0);
	return {
		onDragStart: () => store.dispatch(startUndoGroup()),
		onMove: (ev) => {
			const curr = new Vector(ev.clientX, ev.clientY);
			const rawDelta = curr.clone().sub(prev);
			prev = curr;
			if (rawDelta.len2() === 0) return;

			const state = store.getState();
			const aabb = selectionAsAabb(selectSelectedEntities(state));
			if (!aabb) return;

			const totalDelta = acc.clone().add(rawDelta.scale(1 / state.editor.scale));
			const displacement = snapBoxToGrid(
				new Box(aabb.pos.clone().add(totalDelta), aabb.w, aabb.h),
				state.editor.gridCellSize,
			);
			store.dispatch(moveEntities({
				ids: state.editor.selectionIds,
				dx: totalDelta.x + displacement.x,
				dy: totalDelta.y + displacement.y,
			}));
			acc = displacement.reverse();
		},
		onDragEnd: () => store.dispatch(stopUndoGroup()),
	};
}

/** Pulls a handle: moves its corner, makes one in the middle of an edge, or sets a circle's radius */
function dragHandle(store: EditorStore, { entityId, kind, vertexId, x, y }: Handle): PressHandlers {
	if (kind === 'edge') {
		return {
			onDragStart: () => store.dispatch(startUndoGroup()),
			onMove: (ev) => store.dispatch(moveCircleEdge(entityId, toWorld(store.getState().editor, ev))),
			onDragEnd: () => store.dispatch(stopUndoGroup()),
		};
	}
	const id = kind === 'corner' ? vertexId! : nanoid();
	const move = moveCorners(store, entityId, id);
	return {
		...move,
		onDragStart: () => {
			// before the corner is there, so that both are one undo step
			move.onDragStart?.();
			if (kind === 'middle') store.dispatch(insertVertex({ entityId, afterId: vertexId!, vertex: { id, x, y } }));
			if (store.getState().editor.selectSeveral) store.dispatch(addVertexToSelection({ entityId, vertexId: id }));
			else selectCorner(store, entityId, id);
		},
	};
}

/** Moves the corner `vertexId` along with the pointer, on the grid, and the other selected corners with it */
function moveCorners(store: EditorStore, entityId: string, vertexId: string): PressHandlers {
	return {
		onDragStart: () => store.dispatch(startUndoGroup()),
		onMove: (ev) => {
			const { editor } = store.getState();
			store.dispatch(moveVertices({
				primaryId: vertexId,
				primaryPos: snapToGrid(toWorld(editor, ev), editor.gridCellSize),
				otherIds: editor.vertexSelectionIds,
			}));
		},
		onDragEnd: () => {
			const state = store.getState();
			const moved = new Set(state.editor.vertexSelectionIds).add(vertexId);
			const touchedIds = selectLevel(state).entities
				.filter((e) => isPolygonEntity(e) && e.params.vertices.some((v) => moved.has(v.id)))
				.map((e) => e.id);
			store.dispatch(mergeRedundantVertices({
				entityIds: touchedIds.length > 0 ? touchedIds : [entityId],
				protectedIds: [...moved],
			}));
			store.dispatch(stopUndoGroup());
		},
	};
}

function entitiesInSelectionBox(store: EditorStore): string[] {
	const state = store.getState();
	const box = selectionBoxAsSat(state.editor.selectionBox);
	if (!box) return [];
	return selectLevel(state).entities
		.filter((entity) => {
			const shape = entityAsSat(entity);
			if (shape.kind === 'circle') {
				return box instanceof Vector ? pointInCircle(box, shape.circle) : testPolygonCircle(box, shape.circle);
			}
			return shape.polygons.some((polygon) => (
				box instanceof Vector ? pointInPolygon(box, polygon) : testPolygonPolygon(box, polygon)
			));
		})
		.map((entity) => entity.id);
}

/** Drags out an area; what it touches becomes the selection, or joins it */
function selectArea(store: EditorStore, start: ScreenPoint, isAdding: (ev: PointerEvent) => boolean): PressHandlers {
	return {
		onDragStart: () => store.dispatch(startSelectionBox(toWorld(store.getState().editor, start))),
		onMove: (ev) => store.dispatch(updateSelectionBox(toWorld(store.getState().editor, ev))),
		onDragEnd: (ev) => {
			// cancelled (a second finger, the editor closed): selects nothing
			if (ev) {
				const ids = entitiesInSelectionBox(store);
				store.dispatch(isAdding(ev) ? addToSelection(ids) : selectAndCleanEntities(ids));
			}
			store.dispatch(endSelectionBox());
		},
	};
}

/** Drags out a rectangle or circle */
function dragShape(store: EditorStore, press: Press): PressHandlers {
	const start = toWorld(store.getState().editor, press);
	return {
		onMove: (ev) => store.dispatch(setDrawBox({ start, end: toWorld(store.getState().editor, ev) })),
		onDragEnd: (ev) => {
			store.dispatch(setDrawBox(null));
			if (ev) store.dispatch(addShape(start, toWorld(store.getState().editor, ev)));
		},
	};
}

/** Adds the tool's object, or a corner to the drawing */
function place(store: EditorStore, point: IPoint): void {
	if (store.getState().editor.mode === EditorMode.addBlock) store.dispatch(createEntityAt(point));
	else store.dispatch(placeVertexAt(point));
}

function toggleEntity(store: EditorStore, entity: EditorEntity): void {
	if (store.getState().editor.selectionIds.includes(entity.id)) {
		const vertexIds = isPolygonEntity(entity) ? entity.params.vertices.map((v) => v.id) : undefined;
		store.dispatch(removeFromSelection({ entityId: entity.id, vertexIds }));
	} else {
		store.dispatch(addToSelection([entity.id]));
	}
}

function toggleCorner(store: EditorStore, entityId: string, vertexId: string): void {
	const selected = store.getState().editor.vertexSelectionIds.includes(vertexId);
	store.dispatch(selected ? removeVertexFromSelection(vertexId) : addVertexToSelection({ entityId, vertexId }));
}

function selectCorner(store: EditorStore, entityId: string, vertexId: string): void {
	if (store.getState().editor.vertexSelectionIds.includes(vertexId)) return;
	store.dispatch(setVertexSelection({ entityIds: [entityId], vertexIds: [vertexId] }));
}

/** A click in the middle of an edge draws more corners into it; a corner is selected by the press itself */
function clickHandle(store: EditorStore, handle: Handle): void {
	if (handle.kind === 'middle') store.dispatch(startEditingPolygon(handle.entityId, handle));
}

/** A click on an object that was already selected gives up its selected corners */
function clearCorners(store: EditorStore): void {
	const { selectionIds, vertexSelectionIds } = store.getState().editor;
	if (vertexSelectionIds.length > 0) store.dispatch(setSelection(selectionIds));
}

/** A press while a tool that adds something is active */
function pressWithDrawingTool(store: EditorStore, press: Press, pressed: Hit | null): void {
	if (press.button !== 0) return;
	const state = store.getState();
	const { tool, mode, selectionIds } = state.editor;
	let hit = pressed;
	if (press.pointerType === 'touch' && mode === EditorMode.addBlock && toolHasMaterial(tool) && selectionIds.length > 0) {
		const near = handleUnderFinger(state, toWorld(state.editor, press), pressed?.entityId);
		if (near) hit = { entityId: near.entityId, handle: near };
	}

	const clickPlaces = (): void => place(store, placementPoint(store, press));

	// the object just drawn is selected: dragging it (or its handles) changes it, without going back to Select
	if (mode === EditorMode.addBlock && hit && toolHasMaterial(tool) && selectionIds.includes(hit.entityId)) {
		const { handle } = hit;
		followPress(store, press, {
			...(handle ? dragHandle(store, handle) : moveSelection(store, press)),
			onClick: () => {
				if (tool === Tool.shape) {
					if (handle?.kind === 'middle' && press.pointerType !== 'touch') clickHandle(store, handle);
					else clickPlaces();
				} else if (pressed?.entityId !== hit.entityId) {
					// a finger beside the circle, near its handle: a tap is for the cell it's in
					store.dispatch(addShape(toWorld(store.getState().editor, press), null));
				}
			},
		});
		return;
	}
	if (mode === EditorMode.addBlock && toolHasMaterial(tool)) {
		followPress(store, press, {
			...dragShape(store, press),
			// a rectangle or circle by dragging; a click starts a shape corner by corner
			onClick: () => {
				if (tool === Tool.shape) clickPlaces();
				else store.dispatch(addShape(toWorld(store.getState().editor, press), null));
			},
		});
		return;
	}
	if (press.pointerType === 'touch') {
		// on release, so that the finger can still aim, and a second one can make it a pinch
		followPress(store, press, { onClick: clickPlaces, onDragEnd: (ev) => ev && place(store, placementPoint(store, ev)) });
		return;
	}
	clickPlaces();
}

/** Select, with a mouse or pen: a press selects at once, and drags what it selected */
function pressWithMouse(store: EditorStore, press: Press, hit: Hit | null, isDoubleClick: () => boolean): void {
	const { selectSeveral } = store.getState().editor;
	const additive = press.additive || selectSeveral;
	const entity = hit && selectLevel(store.getState()).entities.find((e) => e.id === hit.entityId);
	if (!hit || !entity) {
		followPress(store, press, {
			...selectArea(store, press, (ev) => selectSeveral || isAdditive(ev)),
			onClick: (ev) => {
				if (!selectSeveral && !isAdditive(ev)) store.dispatch(selectAndCleanEntities([]));
			},
		});
		return;
	}

	const { handle } = hit;
	if (handle) {
		if (handle.kind === 'corner') {
			if (additive) toggleCorner(store, entity.id, handle.vertexId!);
			else selectCorner(store, entity.id, handle.vertexId!);
		}
		followPress(store, press, { ...dragHandle(store, handle), onClick: () => clickHandle(store, handle) });
		return;
	}

	// double click on a shape: draw more corners into it
	if (!additive && isPolygonEntity(entity) && isDoubleClick()) {
		store.dispatch(startEditingPolygon(entity.id, toWorld(store.getState().editor, press)));
		return;
	}
	const wasSelected = store.getState().editor.selectionIds.includes(entity.id);
	if (additive) toggleEntity(store, entity);
	else if (!wasSelected) store.dispatch(selectAndCleanEntities([entity.id]));
	followPress(store, press, {
		...moveSelection(store, press),
		onClick: () => {
			if (wasSelected && !additive) clearCorners(store);
		},
	});
}

/**
 * Select, with a finger: a tap selects, and only what's already selected moves; anything else moves the view, so
 * that nothing shifts by accident. With "Select several" on, taps add and take out, and a drag selects an area.
 */
function pressWithFinger(store: EditorStore, press: Press, pressed: Hit | null, isDoubleTap: () => boolean): void {
	const state = store.getState();
	const { editor } = state;
	const { entities } = selectLevel(state);
	const { selectSeveral } = editor;
	const selectedIds = new Set(editor.selectionIds);
	const handle = handleUnderFinger(state, toWorld(editor, press), pressed?.entityId);

	const entityId = handle?.entityId ?? pressed?.entityId;
	const entity = entities.find((e) => e.id === entityId);
	const onClick = (): void => {
		if (!entity) {
			if (!selectSeveral) store.dispatch(selectAndCleanEntities([]));
		} else if (selectSeveral) {
			toggleEntity(store, entity);
		} else if (isPolygonEntity(entity) && isDoubleTap()) {
			store.dispatch(startEditingPolygon(entity.id, toWorld(store.getState().editor, press)));
		} else if (selectedIds.has(entity.id)) {
			clearCorners(store);
		} else {
			store.dispatch(selectAndCleanEntities([entity.id]));
		}
	};
	if (handle) {
		followPress(store, press, {
			...dragHandle(store, handle),
			onClick: () => {
				// a tap on another handle is one on its object: with a finger it's easily hit by accident
				if (handle.kind !== 'corner') onClick();
				else if (selectSeveral) toggleCorner(store, handle.entityId, handle.vertexId!);
				else selectCorner(store, handle.entityId, handle.vertexId!);
			},
		});
	} else if (selectSeveral) {
		followPress(store, press, { ...selectArea(store, press, () => true), onClick });
	} else if (entity && selectedIds.has(entity.id)) {
		followPress(store, press, { ...moveSelection(store, press), onClick });
	} else {
		followPress(store, press, { onMove: followPan(store, press), onClick });
	}
}

/**
 * Returns stable Pixi pointerdown handlers for entities, vertices, and the grid background.
 */
export function useCanvasPointerHandlers() {
	const store = useEditorStore();
	const lastClick = useRef<(ScreenPoint & { entityId: string; time: number }) | null>(null);

	const onPress = useCallback((ev: FederatedPointerEvent, hit: Hit | null) => {
		if (ev.pointerType === 'mouse' && ev.button === 1) return;
		// a second finger is for the pinch / two-finger pan, not for placing or selecting
		if (!ev.isPrimary) return;
		if (isDragging(store)) return;
		const { editor } = store.getState();
		if (editor.mode === EditorMode.pan) return;
		// not also for the background
		if (hit) ev.stopPropagation();

		const press: Press = {
			pointerId: ev.pointerId,
			pointerType: ev.pointerType,
			button: ev.button,
			clientX: ev.global.x + editor.renderZone.x,
			clientY: ev.global.y + editor.renderZone.y,
			additive: isAdditive(ev),
		};
		if (isAddMode(editor.mode)) {
			pressWithDrawingTool(store, press, hit);
			return;
		}

		const isTouch = press.pointerType === 'touch';
		/** Whether this click follows one on the same object; remembers it for the next */
		const isDouble = (): boolean => {
			const last = lastClick.current;
			const click = { entityId: hit!.entityId, time: performance.now(), clientX: press.clientX, clientY: press.clientY };
			const double = last?.entityId === click.entityId && click.time - last.time < DOUBLE_CLICK_MS
				&& Math.hypot(click.clientX - last.clientX, click.clientY - last.clientY) < (isTouch ? DOUBLE_TAP_DISTANCE : DOUBLE_CLICK_DISTANCE);
			lastClick.current = double ? null : click;
			return double;
		};
		if (isTouch) pressWithFinger(store, press, hit, isDouble);
		else pressWithMouse(store, press, hit, isDouble);
	}, [store]);

	const onEntityPointerDown = useCallback((entityId: string, ev: FederatedPointerEvent) => onPress(ev, { entityId }), [onPress]);
	const onHandlePointerDown = useCallback(
		(handle: Handle, ev: FederatedPointerEvent) => onPress(ev, { entityId: handle.entityId, handle }),
		[onPress],
	);
	const onBackgroundPointerDown = useCallback((ev: FederatedPointerEvent) => onPress(ev, null), [onPress]);

	// closing the editor in the middle of a drag (embedded in the game): don't leave listeners or an undo group behind
	useEffect(() => () => cancelDrag(store), [store]);

	return {
		onEntityPointerDown,
		onHandlePointerDown,
		onBackgroundPointerDown,
	};
}
