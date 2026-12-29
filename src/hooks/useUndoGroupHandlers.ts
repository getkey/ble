import { useEffect, useMemo, useRef } from 'react';

import { startUndoGroup, stopUndoGroup } from '../store/levelSlice';
import { useEditorDispatch } from './useEditorStore';

/** Handlers that make everything changed while a field has the focus a single undo step */
export function useUndoGroupHandlers(): { onFocus: () => void; onBlur: () => void; onPointerDown: () => void } {
	const dispatch = useEditorDispatch();
	const open = useRef(false);
	// a field that disappears while it has the focus (the selection changed, its dialog closed) gets no blur
	useEffect(() => () => {
		if (open.current) dispatch(stopUndoGroup());
		open.current = false;
	}, [dispatch]);

	return useMemo(() => {
		const start = (): void => {
			open.current = true;
			dispatch(startUndoGroup());
		};
		return {
			onFocus: start,
			// undo ends the group while a slider keeps the focus: the next slide starts another
			onPointerDown: start,
			onBlur: () => {
				open.current = false;
				dispatch(stopUndoGroup());
			},
		};
	}, [dispatch]);
}
