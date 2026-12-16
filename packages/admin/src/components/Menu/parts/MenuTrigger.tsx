import {
	type DropdownMenuTriggerProps,
	DropdownMenu as KobalteMenu,
} from "@kobalte/core/dropdown-menu";
import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import { type Component, omit, Show } from "solid-js";
import type { ButtonProps } from "@/components/Button/Button";
import { getButtonClasses } from "@/components/Button/classes";

//* Kobalte's own props win where they're typed narrower than the button's, eg. no attribute-removing `false`
export type MenuTriggerProps = Omit<
	JSX.ButtonHTMLAttributes<HTMLButtonElement>,
	keyof DropdownMenuTriggerProps
> &
	DropdownMenuTriggerProps &
	Pick<ButtonProps, "variant" | "size" | "shape" | "loading"> & {
		class?: string;
	};

/** Pass a button variant for a standard trigger. Without one the trigger is unstyled. */
const MenuTrigger: Component<MenuTriggerProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const rest = omit(
		props,
		"class",
		"children",
		"variant",
		"size",
		"shape",
		"loading",
		"disabled",
		"aria-busy",
	);

	// ----------------------------------------
	// Render
	return (
		<KobalteMenu.Trigger
			{...rest}
			data-menu-trigger
			disabled={props.loading || props.disabled}
			aria-busy={props.loading ? "true" : props["aria-busy"]}
			class={classNames(
				props.variant ? getButtonClasses(props) : "dropdown-trigger",
				props.class,
			)}
		>
			<Show when={props.loading}>
				<span class="loading-overlay" aria-hidden="true" />
			</Show>
			{props.children}
		</KobalteMenu.Trigger>
	);
};

export default MenuTrigger;
