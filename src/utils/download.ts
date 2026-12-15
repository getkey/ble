/** Has the browser save `blob` as `filename` */
export function downloadBlob(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = filename;
	link.rel = 'noopener';
	document.body.append(link);
	link.click();
	link.remove();
	// some browsers start the download asynchronously
	setTimeout(() => URL.revokeObjectURL(url), 40_000);
}
