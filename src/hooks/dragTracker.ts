/**
 * The one pointer drag in progress per editor store (moving shapes or vertices, a selection box, a pan).
 *
 * - Only the pointer that started it moves it: a second finger can neither start another drag nor take this one over.
 * - Undo/redo shortcuts wait for it to end (an undo in the middle would split it into one undo step per frame).
 * - The editor ends it when it unmounts, so no listener is left behind and no undo group stays open.
 */

type Drag = {
	/** removes the listeners and calls the drag's end handler as for a cancelled pointer */
	cancel: () => void;
};

const activeDrags = new WeakMap<object, Drag>();

export function isDragging(store: object): boolean {
	return activeDrags.has(store);
}

/**
 * Follows the pointer `pointerId` (or each of several, for a two-finger gesture) on the document until it, or one of
 * them, is released or cancelled. Returns false (and does nothing) if another drag is already in progress.
 */
export function startDrag(
	store: object,
	pointerId: number | ReadonlyArray<number>,
	handlers: {
		onMove: (ev: PointerEvent) => void;
		/** `ev` is null when the drag is cancelled (pointercancel, unmount) */
		onEnd: (ev: PointerEvent | null) => void;
	},
): boolean {
	if (activeDrags.has(store)) return false;
	const ids = new Set(typeof pointerId === 'number' ? [pointerId] : pointerId);

	const onMove = (ev: PointerEvent) => {
		if (ids.has(ev.pointerId)) handlers.onMove(ev);
	};
	const end = (ev: PointerEvent | null) => {
		document.removeEventListener('pointermove', onMove);
		document.removeEventListener('pointerup', onUp);
		document.removeEventListener('pointercancel', onCancel);
		activeDrags.delete(store);
		handlers.onEnd(ev);
	};
	const onUp = (ev: PointerEvent) => {
		if (ids.has(ev.pointerId)) end(ev);
	};
	const onCancel = (ev: PointerEvent) => {
		if (ids.has(ev.pointerId)) end(null);
	};

	document.addEventListener('pointermove', onMove);
	document.addEventListener('pointerup', onUp);
	document.addEventListener('pointercancel', onCancel);
	activeDrags.set(store, { cancel: () => end(null) });
	return true;
}

export function cancelDrag(store: object): void {
	activeDrags.get(store)?.cancel();
}
