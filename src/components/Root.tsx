import React, { useCallback, useEffect, useMemo, useRef, useState, type FunctionComponent } from 'react';
import { Application } from '@pixi/react';
import type { Application as PixiApplication } from 'pixi.js';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { Provider } from 'react-redux';
import { ToastContainer, Zoom } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

import '../global.css';
import { getEditor, type DraftLibrary } from '../drafts/library';
import { DraftLibraryContext } from '../hooks/useDrafts';
import { useEditorInteractions } from '../hooks/useEditorInteractions';
import { EditorReduxContext, useEditorDispatch } from '../hooks/useEditorStore';
import { EditorHostContext, type EditorHostCallbacks } from '../hooks/useHost';
import { useInitialLevel } from '../hooks/useInitialLevel';
import { LayoutContext, useMeasuredLayout } from '../hooks/useLayout';
import { editorI18n, isRtlLanguage, resolveLanguage } from '../i18n';
import { setFontLoaded, setPosition, setScale, startScale } from '../store/editorSlice';
import type { EditorStore } from '../store/index';
import { loadEditorFont } from '../utils/font';
import { skipRenderWhileLost } from '../utils/graphicsLoss';
import { initLevelWasm } from '../utils/level';
import { EDITOR_TOAST_CONTAINER } from '../utils/toast';
import Overlays from './Overlays';
import PixiApp from './PixiApp';
import ToolRail from './ToolRail';
import TopBar from './TopBar';
import './pixiExtend';

export type EditorProps = EditorHostCallbacks & {
	/**
	 * Optional level JSON to open in the editor (e.g. from a community level list), as a draft of its own: it doesn't
	 * replace what was there.
	 */
	initialLevel?: Record<string, unknown>;
	/** Stable key for `initialLevel` (e.g. levelId) so returning from Play doesn't open it again. */
	initialLevelKey?: string;
	/**
	 * Where `initialLevel` is from, in the host's own words: the user's changed draft of the same origin opens instead,
	 * and `onTest` and `onUpload` get it back. Without one, the level is a new one.
	 */
	initialLevelOrigin?: string;
	/** Optional BCP 47 language code from a host app (falls back to ?lng= and navigator.languages). */
	language?: string;
	/**
	 * Where to centre the view when the editor opens, e.g. the player's last position when coming back from testing
	 * the level, in the coordinates of the level last given to `onTest` (Test moves the level near (0,0), and the editor
	 * undoes that). Applied once per new object.
	 */
	viewCenter?: { x: number; y: number };
};

type InnerProps = {
	store: EditorStore;
	initialLevel?: Record<string, unknown>;
	initialLevelKey?: string;
	initialLevelOrigin?: string;
	viewCenter?: { x: number; y: number };
	host: EditorHostCallbacks;
};

const EditorInner: FunctionComponent<InnerProps> = ({ store, initialLevel, initialLevelKey, initialLevelOrigin, viewCenter, host }) => {
	const { t, i18n } = useTranslation();
	const dispatch = useEditorDispatch();
	const rootRef = useRef<HTMLDivElement | null>(null);
	const layout = useMeasuredLayout(rootRef);
	const canvasContainerRef = useRef<HTMLDivElement | null>(null);
	const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
	const activeLang = i18n.resolvedLanguage ?? i18n.language ?? 'en';
	const dir = isRtlLanguage(activeLang) ? 'rtl' : 'ltr';

	useEditorInteractions(canvas);

	// each time the editor opens, the game's zoom for this screen (the editor's state outlives it), except coming back
	// from testing the level (viewCenter), in the middle of editing it
	const openedFromTest = useRef(viewCenter !== undefined);
	useEffect(() => {
		if (!openedFromTest.current) dispatch(setScale(startScale(window.innerWidth, window.innerHeight)));
	}, [dispatch]);

	useEffect(() => {
		let active = true;
		void loadEditorFont().then((ok) => {
			if (active && ok) dispatch(setFontLoaded());
		});
		return () => {
			active = false;
		};
	}, [dispatch]);

	useInitialLevel(initialLevel, initialLevelKey, initialLevelOrigin);

	useEffect(() => {
		if (!viewCenter) return;
		// in the coordinates of the level last given to onTest, which was moved near (0,0)
		const { testOffset } = store.getState().editor;
		dispatch(setPosition({ x: viewCenter.x - testOffset.x, y: viewCenter.y - testOffset.y }));
	}, [dispatch, store, viewCenter]);

	const handleInit = useCallback((app: PixiApplication) => {
		skipRenderWhileLost(app);
		setCanvas(app.canvas);
	}, []);

	return (
		<EditorHostContext.Provider value={host}>
			<LayoutContext.Provider value={layout}>
				<div className={layout.touch ? 'ble-editor' : 'ble-editor compact'} lang={activeLang} dir={dir} ref={rootRef}>
					<TopBar />
					<div className="ble-stage">
						<div className="ble-canvas" ref={canvasContainerRef}>
							<Application
								background={0x121f1f}
								antialias
								// sharp on high-density screens: drawn at the device's pixels, sized in CSS pixels
								resolution={window.devicePixelRatio || 1}
								autoDensity
								resizeTo={canvasContainerRef}
								onInit={handleInit}
							>
								<Provider context={EditorReduxContext} store={store}>
									<PixiApp />
								</Provider>
							</Application>
						</div>
						<Overlays />
					</div>
					{layout.layout === 'upright' && <ToolRail />}
					<ToastContainer
						containerId={EDITOR_TOAST_CONTAINER}
						// away from the tools and the selection bar
						position="top-center"
						style={{ top: 52 }}
						theme="dark"
						rtl={dir === 'rtl'}
						transition={Zoom} // less distracting
					/>
				</div>
			</LayoutContext.Provider>
		</EditorHostContext.Provider>
	);
};

export const Editor: FunctionComponent<EditorProps> = ({
	initialLevel,
	initialLevelKey,
	initialLevelOrigin,
	language,
	viewCenter,
	onHome,
	onTest,
	onUpload,
}) => {
	const [editor, setEditor] = useState<{ store: EditorStore; library: DraftLibrary } | null>(null);
	const [wasmError, setWasmError] = useState<string | null>(null);
	const targetLanguage = resolveLanguage(undefined, undefined, language);

	useEffect(() => {
		if (editorI18n.resolvedLanguage !== targetLanguage) {
			void editorI18n.changeLanguage(targetLanguage);
		}
	}, [targetLanguage]);

	useEffect(() => {
		let active = true;
		initLevelWasm()
			.then(getEditor)
			.then((opened) => {
				if (active) setEditor(opened);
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

	const dir = isRtlLanguage(targetLanguage) ? 'rtl' : 'ltr';

	if (wasmError) {
		return (
			<I18nextProvider i18n={editorI18n}>
				<div className="ble-editor" lang={targetLanguage} dir={dir}>
					{editorI18n.t('wasm_init_error', { error: wasmError })}
				</div>
			</I18nextProvider>
		);
	}
	if (!editor) {
		return <div className="ble-editor" lang={targetLanguage} dir={dir} />;
	}

	return (
		<I18nextProvider i18n={editorI18n}>
			<Provider context={EditorReduxContext} store={editor.store}>
				<DraftLibraryContext.Provider value={editor.library}>
					<EditorInner
						store={editor.store}
						initialLevel={initialLevel}
						initialLevelKey={initialLevelKey}
						initialLevelOrigin={initialLevelOrigin}
						viewCenter={viewCenter}
						host={host}
					/>
				</DraftLibraryContext.Provider>
			</Provider>
		</I18nextProvider>
	);
};

export default Editor;
