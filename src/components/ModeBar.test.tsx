// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';

import { renderInEditor } from '../test/renderInEditor';
import { AddType } from '../types/entity';
import { EditorMode } from '../types/editor';
import ModeBar from './ModeBar';

afterEach(cleanup);

test('the modes are radios named for screen readers; picking one sets the mode', () => {
	const { store } = renderInEditor(<ModeBar />);
	const pan = screen.getByRole('radio', { name: 'Pan' });
	expect(screen.getByRole('radio', { name: 'Select' })).toHaveProperty('checked', true);

	fireEvent.click(pan);
	expect(store.getState().editor.mode).toBe(EditorMode.pan);
	expect(pan).toHaveProperty('checked', true);
});

test('the add mode opens the type menu, a pick closes it, and its button toggles it', () => {
	const { store } = renderInEditor(<ModeBar />);
	const add = screen.getByRole('radio', { name: 'Add entity' });
	expect(add.getAttribute('aria-expanded')).toBe('false');

	fireEvent.click(add);
	expect(store.getState().editor.mode).toBe(EditorMode.addBlock);
	expect(add.getAttribute('aria-expanded')).toBe('true');

	// arrow keys only change the type (the menu stays open), a click picks and closes
	const ice = screen.getByRole('radio', { name: 'Ice polygon' });
	fireEvent.click(ice, { detail: 1 });
	expect(store.getState().editor.addType).toBe(AddType.iceBlock);
	expect(add.getAttribute('aria-expanded')).toBe('false');

	// Enter on the add radio opens it again
	fireEvent.keyDown(add, { key: 'Enter' });
	expect(add.getAttribute('aria-expanded')).toBe('true');
	fireEvent.keyDown(add, { key: 'Enter' });
	expect(add.getAttribute('aria-expanded')).toBe('false');
});
