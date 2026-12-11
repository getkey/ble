import { createContext, useContext } from 'react';

import type { SerializedLevel } from '../types/snapshot';

export type EditorHostCallbacks = {
	onHome?: () => void;
	onTest?: (level: SerializedLevel) => void;
	onUpload?: (level: SerializedLevel) => void;
};

export const EditorHostContext = createContext<EditorHostCallbacks>({});

export function useEditorHost(): EditorHostCallbacks {
	return useContext(EditorHostContext);
}
