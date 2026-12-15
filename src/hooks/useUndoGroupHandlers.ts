import { useMemo } from 'react';

import { startUndoGroup, stopUndoGroup } from '../store/levelSlice';
import { useEditorDispatch } from './useEditorStore';

/** focus/blur handlers that make everything changed while a field has the focus a single undo step */
export function useUndoGroupHandlers(): { onFocus: () => void; onBlur: () => void } {
	const dispatch = useEditorDispatch();
	return useMemo(() => ({
		onFocus: () => {
			dispatch(startUndoGroup());
		},
		onBlur: () => {
			dispatch(stopUndoGroup());
		},
	}), [dispatch]);
}
