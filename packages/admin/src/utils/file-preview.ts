import { onCleanup } from "solid-js";

/** Releases the temporary preview when its owning memo reruns or unmounts. */
export const createFilePreviewUrl = (file: File) => {
	const url = URL.createObjectURL(file);
	onCleanup(() => URL.revokeObjectURL(url));
	return url;
};

/** Check a dropped file against the same extensions and MIME types as the picker. */
export const fileMatchesAccept = (file: File, accept?: string) => {
	if (!accept) return true;
	const type = file.type.toLowerCase();
	return accept.split(",").some((item) => {
		const value = item.trim().toLowerCase();
		if (!value) return false;
		if (value.startsWith(".")) return file.name.toLowerCase().endsWith(value);
		if (value.endsWith("/*")) return type.startsWith(value.slice(0, -1));
		return type === value;
	});
};
