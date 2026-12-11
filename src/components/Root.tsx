import React, { useCallback, useEffect, useMemo, useRef, useState, type FunctionComponent } from 'react';
import { Application } from '@pixi/react';
import type { Application as PixiApplication } from 'pixi.js';
import { Provider } from 'react-redux';

import '../global.css';
import { useEditorInteractions } from '../hooks/useEditorInteractions';
import { EditorReduxContext, useEditorDispatch } from '../hooks/useEditorStore';
import { EditorHostContext, type EditorHostCallbacks } from '../hooks/useHost';
import { setFontLoaded } from '../store/editorSlice';
import { getEditorStore, loadLevelAndCenter, type EditorStore } from '../store/index';
import { loadEditorFont } from '../utils/font';
import { initLevelWasm } from '../utils/level';
import DomApp from './DomApp';
import PixiApp from './PixiApp';
import './pixiExtend';

export type EditorProps = EditorHostCallbacks & {
	/** Optional level JSON to load into the editor (e.g. opened from a community level list). */
	initialLevel?: Record<string, unknown>;
	/** Stable key for `initialLevel` (e.g. levelId) so returning from Play doesn't overwrite edits or re-prompt. */
	initialLevelKey?: string;
};

let lastLoadedInitialKey: string | undefined;

type InnerProps = {
	store: EditorStore;
	initialLevel?: Record<string, unknown>;
	initialLevelKey?: string;
	host: EditorHostCallbacks;
};

const EditorInner: FunctionComponent<InnerProps> = ({ store, initialLevel, initialLevelKey, host }) => {
	const dispatch = useEditorDispatch();
	const canvasContainerRef = useRef<HTMLDivElement | null>(null);
	const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);

	useEditorInteractions(canvas);

	useEffect(() => {
		let active = true;
		void loadEditorFont().then((ok) => {
			if (active && ok) dispatch(setFontLoaded());
		});
		return () => {
			active = false;
		};
	}, [dispatch]);

	useEffect(() => {
		if (!initialLevel || !initialLevelKey) return;
		if (initialLevelKey === lastLoadedInitialKey) return;
		lastLoadedInitialKey = initialLevelKey;
		if (window.confirm('The saved level will be overwritten. Are you sure?')) {
			dispatch(loadLevelAndCenter(initialLevel));
		}
	}, [dispatch, initialLevel, initialLevelKey]);

	const handleInit = useCallback((app: PixiApplication) => {
		setCanvas(app.canvas);
	}, []);

	return (
		<EditorHostContext.Provider value={host}>
			<div className="ble-editor">
				<div className="ble-ui">
					<DomApp />
				</div>
				<div className="ble-canvas" ref={canvasContainerRef}>
					<Application
						background={0x121f1f}
						antialias
						resizeTo={canvasContainerRef}
						onInit={handleInit}
					>
						<Provider context={EditorReduxContext} store={store}>
							<PixiApp />
						</Provider>
					</Application>
				</div>
			</div>
		</EditorHostContext.Provider>
	);
};

export const Editor: FunctionComponent<EditorProps> = ({
	initialLevel,
	initialLevelKey,
	onHome,
	onTest,
	onUpload,
}) => {
	const [store, setStore] = useState<EditorStore | null>(null);
	const [wasmError, setWasmError] = useState<string | null>(null);

	useEffect(() => {
		let active = true;
		initLevelWasm()
			.then(() => {
				if (active) setStore(getEditorStore());
			})
			.catch((err: unknown) => {
				if (active) setWasmError(err instanceof Error ? err.message : String(err));
			});
		return () => {
			active = false;
		};
	}, []);

	const host = useMemo<EditorHostCallbacks>(
		() => ({ onHome, onTest, onUpload }),
		[onHome, onTest, onUpload],
	);

	if (wasmError) {
		return <div className="ble-editor">Failed to initialize level validator: {wasmError}</div>;
	}
	if (!store) {
		return <div className="ble-editor" />;
	}

	return (
		<Provider context={EditorReduxContext} store={store}>
			<EditorInner
				store={store}
				initialLevel={initialLevel}
				initialLevelKey={initialLevelKey}
				host={host}
			/>
		</Provider>
	);
};

export default Editor;
