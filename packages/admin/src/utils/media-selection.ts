import type { Media } from "@types";

/** Preserve pick order in both directions so the next range starts at the last card checked. */
export const mediaSelectionRange = (
	files: Media[],
	anchorId: number | undefined,
	target: Media,
) => {
	const from = files.findIndex((file) => file.id === anchorId);
	const to = files.findIndex((file) => file.id === target.id);
	if (from < 0 || to < 0 || from === to) return [target];
	return from < to
		? files.slice(from, to + 1)
		: files.slice(to, from + 1).reverse();
};
