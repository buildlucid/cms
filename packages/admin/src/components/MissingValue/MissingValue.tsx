import type { JSX } from "@solidjs/web";
import type { Component } from "solid-js";
import T from "@/translations";

/** Preserve zero when checking whether a cell has content. */
export const hasDisplayValue = (value: JSX.Element) =>
	value != null &&
	value !== false &&
	(typeof value !== "string" || value.trim() !== "");

/** Describe a missing value to screen readers that skip punctuation. */
const MissingValue: Component = () => {
	// ----------------------------------------
	// Render
	return (
		<span data-missing-value class="text-muted">
			<span aria-hidden="true">—</span>
			<span class="sr-only">{T()("common.no.value")}</span>
		</span>
	);
};

export default MissingValue;
