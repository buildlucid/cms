/** Saves a file the browser built, eg. an export or recovery codes, through a temporary link. */
const downloadFile = (file: Blob, fileName: string) => {
	const url = URL.createObjectURL(file);
	const link = document.createElement("a");
	link.href = url;
	link.download = fileName;
	link.click();
	// oxlint-disable-next-line lucid/comments -- early revoke cancels downloads in some browsers
	// Revoke on a later tick; some browsers cancel the download if the URL is revoked before it starts.
	window.setTimeout(() => URL.revokeObjectURL(url));
};

export default downloadFile;
