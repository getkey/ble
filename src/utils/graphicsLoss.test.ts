import { expect, test, vi } from 'vitest';
import { RendererType, Ticker, UPDATE_PRIORITY, type Application } from 'pixi.js';

import { skipRenderWhileLost } from './graphicsLoss';

/** As Pixi sets an app up: `render` comes from the prototype, and its ticker already calls it */
function fakeApp(type = RendererType.WEBGL) {
	const context = { isLost: false };
	const draw = vi.fn();
	class App {
		renderer = { type, context };
		ticker = new Ticker();
		render() { draw(); }
	}
	const app = new App();
	app.ticker.add(app.render, app, UPDATE_PRIORITY.LOW);
	skipRenderWhileLost(app as unknown as Application);
	let time = app.ticker.lastTime;
	return { app, context, draw, frame: () => app.ticker.update(time += 16) };
}

test('draws once per frame, but not while the graphics are lost', () => {
	const { context, draw, frame } = fakeApp();
	frame();
	expect(draw).toHaveBeenCalledTimes(1);

	context.isLost = true;
	frame();
	expect(draw).toHaveBeenCalledTimes(1);

	context.isLost = false;
	frame();
	expect(draw).toHaveBeenCalledTimes(2);
});

test('a resize draws nothing either while they are lost', () => {
	const { app, context, draw } = fakeApp();
	context.isLost = true;
	app.render(); // what Pixi does on a resize
	expect(draw).not.toHaveBeenCalled();
});

test('a renderer that is not WebGL always draws', () => {
	const { context, draw, frame } = fakeApp(RendererType.WEBGPU);
	context.isLost = true;
	frame();
	expect(draw).toHaveBeenCalledTimes(1);
});
