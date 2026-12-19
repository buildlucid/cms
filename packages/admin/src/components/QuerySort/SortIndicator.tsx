import classNames from "classnames";
import { TbOutlineSelector, TbOutlineArrowUp } from "solid-icons/tb";
import { type Component, Show } from "solid-js";
import type { SortDirection } from "@/hooks/useQueryState/types";

/** Header and menu both cycle through ascending, descending, and the unsorted state. */
export const nextSortDirection = (
	current: SortDirection | undefined,
): SortDirection | undefined => {
	if (!current) return "asc";
	if (current === "asc") return "desc";
	return undefined;
};

export const SortIndicator: Component<{ direction?: SortDirection }> = (
	props,
) => {
	// ----------------------------------------
	// Render
	return (
		<Show
			when={props.direction}
			fallback={
				<TbOutlineSelector
					aria-hidden="true"
					class="size-3.5 shrink-0 text-icon"
				/>
			}
		>
			<TbOutlineArrowUp
				aria-hidden="true"
				class={classNames("size-3.5 shrink-0 text-primary", {
					"rotate-180": props.direction === "desc",
				})}
			/>
		</Show>
	);
};
