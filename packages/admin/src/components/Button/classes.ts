import classnames from "classnames";
import type { ButtonProps } from "@/components/Button/Button";

export const getButtonClasses = ({
	variant = "primary",
	size = "md",
	shape = "standard",
	loading,
	permitted,
}: Pick<ButtonProps, "variant" | "size" | "shape" | "loading"> & {
	permitted?: boolean;
}) => {
	const iconOnly = shape !== "standard";
	const ghost = variant === "ghost" || variant === "danger-ghost";

	return classnames(
		"relative flex items-center justify-center text-center font-medium select-none focus-ring pressable aria-disabled:cursor-not-allowed aria-disabled:opacity-80",
		{
			"disabled:cursor-not-allowed": !loading,
			//* Secondary buttons have disabled colors of their own. Loading buttons stay opaque under the pulse.
			"disabled:opacity-50": !loading && variant !== "secondary",
			// Variants
			"forced-colors:border":
				variant === "primary" ||
				variant === "secondary" ||
				variant === "danger",
			"bg-primary hover:bg-primary-hover text-primary-foreground":
				variant === "primary",
			"bg-secondary hover:bg-secondary-hover text-secondary-foreground disabled:bg-secondary-disabled disabled:text-secondary-disabled-foreground":
				variant === "secondary",
			"bg-input border border-border text-subtitle hover:border-body/25 hover:bg-card-hover hover:text-title data-expanded:border-body/25 data-expanded:bg-card-hover data-expanded:text-title aria-pressed:border-secondary aria-pressed:bg-secondary aria-pressed:text-secondary-foreground aria-pressed:hover:bg-secondary-hover":
				variant === "outline",
			"bg-danger hover:bg-danger-hover text-danger-foreground":
				variant === "danger",
			"bg-input border border-border text-subtitle hover:border-danger-low-border hover:bg-danger-low hover:text-danger-low-foreground":
				variant === "danger-outline",
			"text-icon": iconOnly && ghost,
			"text-muted": !iconOnly && ghost,
			"hover:text-title hover:bg-card-hover data-expanded:text-title data-expanded:bg-card-hover":
				variant === "ghost",
			"hover:text-danger-low-foreground hover:bg-danger-low":
				variant === "danger-ghost",
			"text-icon not-disabled:hover:text-icon-hover not-disabled:hover:bg-background-hover data-expanded:bg-background-hover aria-pressed:text-primary aria-pressed:hover:text-primary-hover":
				variant === "toolbar",

			// Shape
			"rounded-full": shape === "circle",
			"rounded-md": shape !== "circle",
			"icon-button": iconOnly,
			"max-w-full wrap-anywhere py-1 [&>svg]:shrink-0": !iconOnly,
			"gap-1.5": !iconOnly && (size === "xs" || size === "sm"),
			"gap-2": !iconOnly && (size === "md" || size === "lg"),
			"shadow-raised": variant === "outline" || variant === "danger-outline",

			// Sizes
			"px-2 min-h-7 text-xs pointer-coarse:min-h-8": size === "xs" && !iconOnly,
			"px-2.5 min-h-8 text-ui pointer-coarse:min-h-9":
				size === "sm" && !iconOnly,
			"px-3.5 min-h-9 text-sm pointer-coarse:min-h-10":
				size === "md" && !iconOnly,
			"px-5 min-h-11 text-sm": size === "lg" && !iconOnly,
			"size-7 pointer-coarse:size-8": size === "xs" && iconOnly,
			"size-8 pointer-coarse:size-9": size === "sm" && iconOnly,
			"size-9 pointer-coarse:size-10": size === "md" && iconOnly,
			"size-11": size === "lg" && iconOnly,

			"opacity-50 cursor-not-allowed": permitted === false,
		},
	);
};
