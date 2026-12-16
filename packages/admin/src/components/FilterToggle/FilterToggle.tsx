import classNames from "classnames";
import {
	TbOutlineAdjustmentsHorizontal,
	TbOutlineRotate,
	TbOutlineX,
} from "solid-icons/tb";
import { type Component, Show, createEffect, createUniqueId } from "solid-js";
import Tooltip from "@/components/Tooltip/Tooltip";
import type { QueryStateResponse } from "@/hooks/useQueryState/useQueryState";
import T from "@/translations";

//* A page and its open drawer can both have filters. Return to the one that owns this query.
const triggers = new WeakMap<QueryStateResponse, HTMLButtonElement>();

export const focusFilterToggle = (state: QueryStateResponse) => {
	triggers.get(state)?.focus();
};

export interface FilterToggleProps {
	open: boolean;
	onOpenChange: (_open: boolean) => void;
	/** Used to highlight the button when filters are applied. */
	queryState: QueryStateResponse;
	/** A flat control in a listing toolbar, outlined elsewhere. */
	variant?: "listing" | "outline";
	/** Replaces the clear icon with an active filter count until hovered or focused. */
	count?: number;
	/** Overrides the highlighted state. */
	active?: boolean;
	/** Adds a clear button to the end of the toggle while filters are applied. */
	onReset?: () => void;
	disabled?: boolean;
	class?: string;
}

/**
 * A button that opens and closes a filter panel. It is highlighted when
 * filters are applied, and with `onReset` gains a button that clears them.
 *
 * @example
 * ```tsx
 * import { FilterToggle } from "@lucidcms/admin/components";
 *
 * return (
 * 	<FilterToggle
 * 		open={filtersOpen()}
 * 		onOpenChange={setFiltersOpen}
 * 		queryState={queryState}
 * 		onReset={queryState.resetFilters}
 * 	/>
 * );
 * ```
 */
const FilterToggle: Component<FilterToggleProps> = (props) => {
	// ----------------------------------------
	// State
	const descriptionId = createUniqueId();
	let toggle: HTMLButtonElement | undefined;

	// ----------------------------------------
	// Memos
	const listing = () => props.variant === "listing";
	const active = () =>
		props.active ??
		(props.count === undefined
			? !props.queryState.filtersAreDefault()
			: props.count > 0);
	const resettable = () => active() && props.onReset !== undefined;
	const resetLabel = () =>
		props.count
			? T()("filter.reset.count", { count: props.count })
			: T()("actions.reset.filters");
	const description = () =>
		props.count
			? T()("filter.active.count", { count: props.count })
			: undefined;

	// ----------------------------------------
	// Effects
	createEffect(
		() => props.queryState,
		(state) => {
			if (!toggle) return;
			triggers.set(state, toggle);
			return () => {
				if (triggers.get(state) === toggle) triggers.delete(state);
			};
		},
	);

	// ----------------------------------------
	// Functions
	const reset = () => {
		toggle?.focus({ preventScroll: true });
		if (props.open) props.onOpenChange(false);
		props.onReset?.();
	};

	// ----------------------------------------
	// Render
	return (
		<div
			data-filter-toggle
			class={classNames(
				"flex shrink-0",
				{
					"rounded-md border shadow-raised transition-colors": !listing(),
					"border-primary-low-border bg-primary-low text-primary-low-foreground":
						!listing() && (props.open || active()),
					"border-border bg-input text-subtitle hover:border-body/25":
						!listing() && !props.open && !active(),
				},
				props.class,
			)}
		>
			<button
				ref={toggle}
				type="button"
				class={classNames(
					listing()
						? "listing-control"
						: "flex min-h-7.5 items-center justify-center gap-1.5 px-2.5 text-ui font-medium transition-colors focus-ring disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-8.5 enabled:hover:bg-title/5",
					{
						"rounded-s-[calc(var(--radius-md)-1px)]": !listing(),
						"rounded-e-[calc(var(--radius-md)-1px)]":
							!listing() && !resettable(),
					},
				)}
				aria-expanded={props.open ? "true" : "false"}
				aria-describedby={props.count ? descriptionId : undefined}
				disabled={props.disabled}
				onClick={() => props.onOpenChange(!props.open)}
			>
				<TbOutlineAdjustmentsHorizontal size={14} aria-hidden="true" />
				<span>{T()("common.filter")}</span>
				<span hidden id={descriptionId}>
					{description()}
				</span>
			</button>
			<Show when={resettable()}>
				<Tooltip
					data-filter-reset
					class={classNames(
						"group/reset flex min-w-7 items-center justify-center transition-colors focus-ring disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-w-9",
						listing()
							? "rounded-md"
							: "rounded-e-[calc(var(--radius-md)-1px)] border-s border-primary-low-border enabled:hover:bg-danger-low enabled:hover:text-danger-low-foreground focus-visible:bg-danger-low focus-visible:text-danger-low-foreground",
					)}
					disabled={props.disabled}
					aria-label={resetLabel()}
					content={resetLabel()}
					onClick={reset}
				>
					<Show
						when={props.count}
						fallback={<TbOutlineX size={14} aria-hidden="true" />}
					>
						<span
							aria-hidden="true"
							class="relative flex h-5 min-w-5 items-center justify-center gap-1 rounded-md bg-primary-low px-1 text-xs font-medium text-primary-low-foreground tabular-nums transition-colors group-hover/reset:bg-danger-low group-hover/reset:text-danger-low-foreground group-focus-visible/reset:bg-danger-low group-focus-visible/reset:text-danger-low-foreground pointer-coarse:h-6 pointer-coarse:px-1.5"
						>
							<span class="pointer-fine:group-hover/reset:invisible pointer-fine:group-focus-visible/reset:invisible">
								{props.count}
							</span>
							<TbOutlineRotate
								size={14}
								class="absolute hidden group-hover/reset:block group-focus-visible/reset:block pointer-coarse:static pointer-coarse:block"
							/>
						</span>
					</Show>
				</Tooltip>
			</Show>
		</div>
	);
};

export default FilterToggle;
