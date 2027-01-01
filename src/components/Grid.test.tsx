// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, cleanup } from '@testing-library/react';
import { RendererType, type Texture } from 'pixi.js';

import { setScale } from '../store/editorSlice';
import { renderInEditor } from '../test/renderInEditor';
import Grid from './Grid';

const { app } = vi.hoisted(() => ({ app: {} as { canvas: HTMLCanvasElement; renderer: unknown } }));
vi.mock('@pixi/react', () => ({ extend: () => {}, useApplication: () => ({ app, isInitialised: true }) }));

/** the textures drawn so far */
let drawn: Texture[];
let context: { isLost: boolean };

beforeEach(() => {
	// React DOM doesn't know Pixi's elements
	vi.spyOn(console, 'error').mockImplementation(() => {});
	drawn = [];
	context = { isLost: false };
	app.canvas = document.createElement('canvas');
	app.renderer = { type: RendererType.WEBGL, context, render: ({ target }: { target: Texture }) => drawn.push(target) };
});
afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

const graphicsBack = () => {
	context.isLost = false;
	app.canvas.dispatchEvent(new Event('webglcontextrestored'));
};

test('the tiles are drawn again when the graphics come back', () => {
	const { store } = renderInEditor(<Grid onBackgroundPointerDown={() => {}} />);
	act(() => { store.dispatch(setScale(0.3)); }); // thicker lines: another tile
	const tiles = [...drawn];
	expect(new Set(tiles).size).toBe(2);

	drawn = [];
	context.isLost = true;
	graphicsBack();
	expect(drawn).toEqual(tiles);
});

test('a tile first needed while the graphics are lost is drawn when they come back', () => {
	const { store } = renderInEditor(<Grid onBackgroundPointerDown={() => {}} />);
	drawn = [];
	context.isLost = true;
	act(() => { store.dispatch(setScale(0.3)); });
	expect(drawn).toEqual([]);

	graphicsBack();
	expect(new Set(drawn).size).toBe(2);
});

test('lost again before they could be used: nothing is drawn until the next time', () => {
	renderInEditor(<Grid onBackgroundPointerDown={() => {}} />);
	drawn = [];
	context.isLost = true;
	app.canvas.dispatchEvent(new Event('webglcontextrestored'));
	expect(drawn).toEqual([]);
	graphicsBack();
	expect(drawn).toHaveLength(1);
});
