import type { Media } from "@types";
import helpers from "@/utils/helpers";

/** A localized file title, falling back to the readable file name. */
export const mediaDisplayTitle = (media: Media, locale?: string) =>
	helpers.getTranslation(media.title, locale) ||
	helpers.formatFileNameTitle(media.fileName) ||
	media.key;

/** File details shared by library cards and document media fields. */
export const mediaFileDetails = (meta: {
	fileSize: number;
	extension?: string;
	width?: number | null;
	height?: number | null;
}) => {
	const summary = [
		meta.extension?.toUpperCase(),
		helpers.bytesToSize(meta.fileSize),
	]
		.filter(Boolean)
		.join(" · ");
	const dimensions =
		meta.width && meta.height ? `${meta.width} × ${meta.height}` : undefined;
	return { summary, dimensions };
};
