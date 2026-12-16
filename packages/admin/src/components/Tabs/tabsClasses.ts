import classNames from "classnames";

/**
 * Segmented tabs sit in a track. Underline tabs align with the content.
 * Use `--tabs-inset` for full-bleed alignment and `--tabs-surface` for the scroll fade color.
 */
export type TabsVariant = "segmented" | "underline";

export type TabsSize = "xs" | "sm" | "md";

const underlineSizes = {
	xs: "h-8 text-xs pointer-coarse:h-9",
	sm: "h-9 text-ui pointer-coarse:h-10",
	md: "h-11 text-sm",
} satisfies Record<TabsSize, string>;

const segmentedSizes = {
	xs: {
		root: "p-0.5",
		item: "h-6 px-2 text-xs pointer-coarse:h-7",
	},
	sm: {
		root: "p-0.5",
		item: "h-6.5 px-2.5 text-ui pointer-coarse:h-8",
	},
	md: {
		root: "p-0.75",
		item: "h-8 px-3 text-sm pointer-coarse:h-9",
	},
} satisfies Record<TabsSize, Record<"root" | "item", string>>;

export const tabsRootClasses = (
	variant: TabsVariant,
	size: TabsSize,
	fill: boolean,
	custom?: string,
) =>
	classNames(
		"relative flex min-w-0 items-center",
		variant === "segmented"
			? [
					"rounded-lg border border-line bg-soft",
					segmentedSizes[size].root,
					fill ? "w-full" : "w-fit max-w-full",
				]
			: "border-b border-line px-(--tabs-inset)",
		custom,
	);

//* tabs that don't fit scroll in one row rather than wrapping
export const tabsScrollerClasses = (variant: TabsVariant) =>
	classNames(
		"relative min-w-0 grow overflow-x-auto overscroll-x-contain scroll-smooth scrollbar-none motion-reduce:scroll-auto",
		//* Extend the hit area and focus ring while keeping each underline aligned with its label.
		{ "-mx-1.5 -mb-px": variant === "underline" },
	);

export const tabsListClasses = (variant: TabsVariant, stretch: boolean) =>
	classNames(
		"flex w-max min-w-full items-center",
		variant === "underline" ? "gap-2" : "gap-0.5",
		{
			"[&>li]:flex-1": stretch,
		},
	);

export const tabsItemClasses = (
	variant: TabsVariant,
	size: TabsSize,
	stretch: boolean,
	active: boolean,
	invalid: boolean,
	custom?: string,
) =>
	classNames(
		"relative flex items-center justify-center gap-1.5 font-medium whitespace-nowrap focus-ring-inset transition-colors duration-100 motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
		variant === "underline"
			? [
					underlineSizes[size],
					"min-w-6 rounded-md px-1.5 after:absolute after:inset-x-1.5 after:bottom-0 after:h-0.5 after:rounded-full",
				]
			: ["rounded-md", segmentedSizes[size].item],
		{
			"w-full": stretch,
			"text-danger-low-foreground": invalid,
			"text-title": active && !invalid,
			"text-muted hover:text-title": !active && !invalid,
			"bg-background shadow-raised inset-ring inset-ring-title/8 dark:bg-border":
				active && variant === "segmented",
			"hover:bg-title/5": !active && variant === "segmented",
			"after:bg-primary": active && !invalid && variant === "underline",
			"after:bg-danger": active && invalid && variant === "underline",
			"hover:after:bg-border": !active && variant === "underline",
			"forced-colors:outline forced-colors:-outline-offset-2 contrast-more:underline":
				active,
		},
		custom,
	);
