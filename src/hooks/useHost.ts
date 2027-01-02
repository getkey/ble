import { createContext, useContext } from 'react';

import type { HostDraft } from '../drafts/library';
import type { SerializedLevel } from '../types/snapshot';

export type EditorHostCallbacks = {
	onHome?: () => void;
	onTest?: (level: SerializedLevel, draft: HostDraft) => void;
	onUpload?: (level: SerializedLevel, draft: HostDraft) => void;
};

export const EditorHostContext = createContext<EditorHostCallbacks>({});

export function useEditorHost(): EditorHostCallbacks {
	return useContext(EditorHostContext);
}
