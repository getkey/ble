export const inIframe = (() => {
	try {
		return window.self !== window.top;
	} catch {
		return true;
	}
})();

type EditorMessage = {
	type: string;
	[key: string]: unknown;
};

export function postMessage(message: EditorMessage): void {
	window.parent.postMessage(message, '*');
}
