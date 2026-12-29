export function isMac(): boolean {
	return navigator.platform.startsWith('Mac');
}

export function isShortcut(ev: { metaKey?: boolean; ctrlKey?: boolean }): boolean {
	return isMac() ? Boolean(ev.metaKey) : Boolean(ev.ctrlKey);
}

/** A click that adds to the selection (or takes out of it) instead of replacing it */
export function isAdditive(ev: { metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean }): boolean {
	return isShortcut(ev) || Boolean(ev.shiftKey);
}
