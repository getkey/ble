// @vitest-environment jsdom
import React from 'react';
import { ToastContainer } from 'react-toastify';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';

import { useInitialLevel } from '../hooks/useInitialLevel';
import { selectLevel, type EditorStore } from '../store/index';
import { setLevelName } from '../store/levelSlice';
import { createTestStore, renderInEditor } from '../test/renderInEditor';
import { removeStorage } from '../utils/storage';
import { EDITOR_TOAST_CONTAINER } from '../utils/toast';
import TopBar from './TopBar';

const level = (name: string) => ({ formatVersion: 0, name, timings: [0, 0], entities: [] });
const nameIn = (store: EditorStore) => selectLevel(store.getState()).name;
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

beforeAll(() => {
	// jsdom has no modal dialogs, and draws nothing
	HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
	HTMLCanvasElement.prototype.getContext = () => null;
});
beforeEach(() => removeStorage('drafts'));
afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

describe('the drafts dialog', () => {
	test('lists the drafts, with the change just made, and opens one', async () => {
		const { store, library } = renderInEditor(<TopBar />);
		act(() => void store.dispatch(setLevelName('First')));
		act(() => library.create());
		act(() => void store.dispatch(setLevelName('Second')));
		press('Drafts');
		await screen.findByRole('button', { name: /^Second Open now|^SecondOpen now/ });
		press(/^First/);
		await waitFor(() => expect(nameIn(store)).toBe('First'));
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	test('duplicates, and deletes after asking', async () => {
		const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
		const { store, library } = renderInEditor(<TopBar />);
		act(() => void store.dispatch(setLevelName('Mine')));
		press('Drafts');
		await screen.findByRole('button', { name: 'Duplicate: Mine' });
		press('Duplicate: Mine');
		await screen.findByRole('button', { name: 'Delete: Mine (2)' });
		press('Delete: Mine');
		expect(await library.list()).toHaveLength(2);
		confirm.mockReturnValue(true);
		press('Delete: Mine');
		await waitFor(() => expect(nameIn(store)).toBe('Mine (2)'));
		expect(screen.queryByRole('button', { name: 'Delete: Mine' })).toBeNull();
	});

	test('a new level is empty', async () => {
		const { store } = renderInEditor(<TopBar />);
		press('Drafts');
		await screen.findByText(/Nothing here yet/);
		press('New level');
		expect(selectLevel(store.getState())).toMatchObject({ name: 'My level', entities: [] });
	});
});

test('an imported file keeps what was open', async () => {
	const { store, library, container } = renderInEditor(<TopBar />);
	act(() => void store.dispatch(setLevelName('Mine')));
	const file = new File([JSON.stringify(level('From a file'))], 'level.json');
	// jsdom's files have no text()
	file.text = async () => JSON.stringify(level('From a file'));
	fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [file] } });
	await waitFor(() => expect(nameIn(store)).toBe('From a file'));
	expect((await library.list()).map(({ name }) => name)).toEqual(['Mine']);
});

describe('the level the host opens the editor with', () => {
	const Host = ({ levelKey, origin }: { levelKey: string; origin?: string }) => {
		useInitialLevel(level('Noob'), levelKey, origin);
		return <><TopBar /><ToastContainer containerId={EDITOR_TOAST_CONTAINER} /></>;
	};

	test('opens without a question, and goes to Test and Upload with its origin', async () => {
		const confirm = vi.spyOn(window, 'confirm');
		const host = { onTest: vi.fn(), onUpload: vi.fn() };
		const { store } = renderInEditor(<Host levelKey="1" origin="campaign:noob" />, undefined, { host });
		await waitFor(() => expect(nameIn(store)).toBe('Noob'));
		press('Test');
		press('Upload');
		expect(host.onTest.mock.calls[0]![1]).toMatchObject({ origin: 'campaign:noob' });
		expect(host.onUpload.mock.calls[0]![1]).toMatchObject({ origin: 'campaign:noob' });
		expect(confirm).not.toHaveBeenCalled();
	});

	test('is opened once per key: coming back from Play leaves the editor as it was', async () => {
		const store = createTestStore();
		const { library } = renderInEditor(<Host levelKey="2" />, store);
		await waitFor(() => expect(nameIn(store)).toBe('Noob'));
		act(() => void store.dispatch(setLevelName('Changed')));
		cleanup();
		renderInEditor(<Host levelKey="2" />, store, { library });
		await act(async () => {});
		expect(nameIn(store)).toBe('Changed');
	});

	test('with a changed draft of it, that one opens, with a way to start over', async () => {
		const store = createTestStore();
		const { library } = renderInEditor(<Host levelKey="3" origin="level:1" />, store);
		await waitFor(() => expect(nameIn(store)).toBe('Noob'));
		act(() => void store.dispatch(setLevelName('Changed')));
		act(() => library.create());
		cleanup();
		renderInEditor(<Host levelKey="4" origin="level:1" />, store, { library });
		await screen.findByText(/the draft you already had/);
		expect(nameIn(store)).toBe('Changed');
		press('Start over from the original');
		expect(nameIn(store)).toBe('Noob');
		expect((await library.list()).map(({ name }) => name)).toEqual(['Changed']);
	});
});
