// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';

import { editorUndo, selectLevel } from '../store';
import type { EditorStore } from '../store';
import { createTestStore, renderInEditor } from '../test/renderInEditor';
import OpacityParam from './OpacityParam';

afterEach(cleanup);

function textOpacity(store: EditorStore): number {
	const text = selectLevel(store.getState()).entities.find((entity) => entity.kind === 'text');
	if (text?.kind !== 'text') throw new Error('the sample level has a text');
	return text.params.opacity;
}

test('dragging the slider is one undo step; the number field shows the value', () => {
	const store = createTestStore();
	const text = selectLevel(store.getState()).entities.find((entity) => entity.kind === 'text')!;
	const before = textOpacity(store);

	const { rerender } = renderInEditor(<OpacityParam entityId={text.id} opacity={before} />, store);
	const slider = screen.getByRole('slider');
	fireEvent.focus(slider);
	for (const value of ['0.9', '0.6', '0.3']) {
		fireEvent.change(slider, { target: { value } });
		rerender(<OpacityParam entityId={text.id} opacity={textOpacity(store)} />);
	}
	fireEvent.blur(slider);
	expect(textOpacity(store)).toBe(0.3);
	expect(screen.getByRole<HTMLInputElement>('spinbutton').value).toBe('0.3');

	store.dispatch(editorUndo());
	expect(textOpacity(store)).toBe(before);
});
