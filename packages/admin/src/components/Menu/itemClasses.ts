import classNames from "classnames";

export type MenuItemVariant = "primary" | "danger";

export interface MenuItemAppearance {
	variant?: MenuItemVariant;
	disabled?: boolean;
	unavailable?: boolean;
	selected?: boolean;
	current?: boolean;
	class?: string;
}

export const menuItemClasses = (props: MenuItemAppearance) =>
	classNames(
		"relative flex min-h-9 md:min-h-7 pointer-coarse:min-h-10 w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-start text-sm text-body focus-ring-inset",
		{
			"data-expanded:bg-card-hover data-expanded:text-title data-highlighted:bg-card-hover data-highlighted:text-title":
				props.variant === undefined && !props.disabled,
			"text-danger-low-foreground data-expanded:bg-danger-low data-highlighted:bg-danger-low":
				props.variant === "danger" && !props.disabled,
			"data-expanded:bg-primary-low data-expanded:text-primary-low-foreground data-highlighted:bg-primary-low data-highlighted:text-primary-low-foreground":
				props.variant === "primary" && !props.disabled,
			"bg-card-hover text-title": props.selected || props.current,
			"forced-colors:underline": props.current,
			"cursor-not-allowed opacity-50": props.disabled || props.unavailable,
		},
		props.class,
	);

/** Keep consecutive destructive actions together, including after filtering. */
export const startsActionGroup = (
	actions: readonly Pick<MenuItemAppearance, "variant">[],
	index: number,
) =>
	index > 0 &&
	(actions[index]?.variant === "danger") !==
		(actions[index - 1]?.variant === "danger");
