export function isShortcut(ev: { metaKey?: boolean; ctrlKey?: boolean }): boolean {
	return navigator.platform.startsWith('Mac') ? Boolean(ev.metaKey) : Boolean(ev.ctrlKey);
}
