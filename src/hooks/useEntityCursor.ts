import { EditorMode } from '../types/editor';
import { useEditorSelector } from './useEditorStore';

/**
 * The cursor over an entity: "move" where pressing it drags it (select mode). Elsewhere none, so the mode's cursor
 * (Level) shows through: Pixi uses the cursor of the deepest thing under the pointer, never its parents'.
 */
export function useEntityCursor(): string | undefined {
	return useEditorSelector((state) => (state.editor.mode === EditorMode.select && !state.editor.panning ? 'move' : undefined));
}
