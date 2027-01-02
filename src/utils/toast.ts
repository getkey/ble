import { toast, type ToastContent, type ToastOptions } from 'react-toastify';

/**
 * The editor's own toast container: a host app (the game) with its own react-toastify container would otherwise show
 * the editor's messages too, and the editor would show the host's.
 */
export const EDITOR_TOAST_CONTAINER = 'ble-editor';

export const editorToast = {
	error: (message: string, options?: ToastOptions) => toast.error(message, { ...options, containerId: EDITOR_TOAST_CONTAINER }),
	info: (message: ToastContent, options?: ToastOptions) => toast.info(message, { ...options, containerId: EDITOR_TOAST_CONTAINER }),
	success: (message: string, options?: ToastOptions) => toast.success(message, { ...options, containerId: EDITOR_TOAST_CONTAINER }),
};
