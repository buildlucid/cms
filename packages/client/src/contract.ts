import type { PreviewTarget } from "@lucidcms/types";

export {
	default as flattenFilters,
	type FlatFilterCondition,
} from "./utils/flatten-filters.js";

/**
 * Shared preview contract for URL parameters, frame names, field markup and script locations. Used
 * by admin and core.
 */

/**
 * Query parameters on preview URLs: the token, which alone marks a request as a preview so caches
 * keyed on the URL keep previews apart, and on the URLs the builder frames, its mark and the
 * admin's theme (`light` or `dark`), for pages that want to match it.
 */
export const previewParams = {
	token: "preview",
	context: "previewContext",
	theme: "previewTheme",
} as const;

export const builderPreviewContext = "builder";

/** The name the builder gives its preview frame. */
export const previewFrameName = "lucid-preview";

/** Marks the element that renders a field, brick or repeater item. */
export const editAttribute = "data-lucid-edit";

/** Key holding preview targets on content objects. */
export const previewTargetKey = "$preview";

/** Elements with this attribute are left alone when a preview update morphs the page. */
export const keepAttribute = "data-lucid-keep";

const maxEditMarkupLength = 4096;
const editMarkupVersion = "1:";

/** CMS preview scripts and their `window` registration keys. */
export const previewScripts = {
	page: { path: "/admin/preview.js", key: Symbol.for("lucid.preview-page") },
	toolbar: {
		path: "/admin/toolbar.js",
		key: Symbol.for("lucid.preview-toolbar"),
	},
} as const;

const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

/** Returns the value when it's shaped like a preview token, otherwise null. */
export const normalizePreviewToken = (
	value: string | null | undefined,
): string | null => (value && tokenPattern.test(value) ? value : null);

/** Whether a window is the builder's preview frame. */
export const isBuilderPreviewFrame = (targetWindow: Window): boolean => {
	if (targetWindow.name !== previewFrameName) return false;
	try {
		return targetWindow.self !== targetWindow.top;
	} catch {
		return true;
	}
};

/** Encodes a target for the edit attribute, or returns null when it's too long to mark. */
export const encodeEditMarkup = (target: PreviewTarget): string | null => {
	const encoded = `${editMarkupVersion}${encodeURIComponent(JSON.stringify(target))}`;
	return encoded.length <= maxEditMarkupLength ? encoded : null;
};

/** Decodes an edit attribute's value, which still needs validating, or returns null when it isn't one. */
export const decodeEditMarkup = (value: string): unknown => {
	if (
		value.length > maxEditMarkupLength ||
		!value.startsWith(editMarkupVersion)
	) {
		return null;
	}
	try {
		return JSON.parse(
			decodeURIComponent(value.slice(editMarkupVersion.length)),
		);
	} catch {
		return null;
	}
};
