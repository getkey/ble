import React, { StrictMode, useEffect, useState, type FunctionComponent } from 'react';
import { createRoot } from 'react-dom/client';

// the game brings its own
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/600.css';
import './standalone.css';
import { Editor } from './components/Root';
import { editorI18n, isRtlLanguage } from './i18n';
import { inIframe, postMessage } from './utils/iframe';

function applyDocumentLanguage(lang: string): void {
	document.documentElement.lang = lang;
	document.documentElement.dir = isRtlLanguage(lang) ? 'rtl' : 'ltr';
	document.title = editorI18n.t('editor_title');
}

applyDocumentLanguage(editorI18n.resolvedLanguage ?? editorI18n.language ?? 'en');
editorI18n.on('languageChanged', applyDocumentLanguage);

const StandaloneApp: FunctionComponent = () => {
	const [initialLevel, setInitialLevel] = useState<Record<string, unknown> | undefined>();
	const [initialLevelKey, setInitialLevelKey] = useState<string | undefined>();

	useEffect(() => {
		const urlParams = new URLSearchParams(window.location.search);
		const levelId = urlParams.get('levelId');
		if (!levelId) return;

		let active = true;
		fetch(`https://assets.bombhopper.io/levels/${encodeURIComponent(levelId)}.json`)
			.then((res) => {
				if (!res.ok) throw new Error(`HTTP ${res.status}`);
				return res.json() as Promise<Record<string, unknown>>;
			})
			.then((level) => {
				if (active) {
					setInitialLevel(level);
					setInitialLevelKey(levelId);
				}
			})
			.catch((err: unknown) => {
				console.error('Failed to load level from levelId query param', err);
			});

		return () => {
			active = false;
		};
	}, []);

	return (
		<Editor
			initialLevel={initialLevel}
			initialLevelKey={initialLevelKey}
			initialLevelOrigin={initialLevelKey && `level:${initialLevelKey}`}
			onHome={inIframe ? () => postMessage({ type: 'home' }) : undefined}
			onTest={inIframe ? (level) => postMessage({ type: 'loadLevel', level }) : undefined}
			onUpload={inIframe ? (level) => postMessage({ type: 'uploadLevel', level }) : undefined}
		/>
	);
};

const root = createRoot(document.getElementById('app-container')!);
root.render(
	<StrictMode>
		<StandaloneApp />
	</StrictMode>,
);
