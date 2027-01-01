import { RendererType, UPDATE_PRIORITY, type Application, type Renderer, type WebGLRenderer } from 'pixi.js';

// The browser can take the graphics (the WebGL context) away at any time, e.g. on a phone short of memory or when the
// graphics driver restarts. It usually gives them back, without anything that was on the graphics card. Pixi puts most
// of it back by itself, except what was drawn there (render textures).

export function isGraphicsLost(renderer: Renderer): boolean {
	return renderer.type === RendererType.WEBGL && (renderer as WebGLRenderer).context.isLost;
}

/**
 * Keeps Pixi from drawing while the graphics are lost: the shaders it prepares then are broken, and using them throws,
 * which stops its render loop for good.
 */
export function skipRenderWhileLost(app: Application): void {
	const { render } = app;
	// the ticker holds the function itself
	app.ticker.remove(render, app);
	app.render = () => {
		if (!isGraphicsLost(app.renderer)) render.call(app);
	};
	app.ticker.add(app.render, app, UPDATE_PRIORITY.LOW);
}
