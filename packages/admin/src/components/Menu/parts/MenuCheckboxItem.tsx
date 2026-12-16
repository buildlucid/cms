import { DropdownMenu as KobalteMenu } from "@kobalte/core/dropdown-menu";
import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import { TbOutlineCheck } from "solid-icons/tb";
import { type Component, children } from "solid-js";
import { menuItemClasses } from "@/components/Menu/itemClasses";

export interface MenuCheckboxItemProps {
	checked: boolean;
	onChange: (_checked: boolean) => void;
	disabled?: boolean;
	/** Keeps an unavailable item selectable so it can explain why. */
	unavailable?: boolean;
	/** @default false */
	closeOnSelect?: boolean;
	/** Text used for typeahead when the children are not plain text. */
	textValue?: string;
	/** Shown at the start like other items' icons, which moves the checkbox to the end. */
	icon?: JSX.Element;
	/** Defaults to the end with an icon and the start without one. */
	indicatorPosition?: "start" | "end";
	class?: string;
	children: JSX.Element;
}

/** A menu item with a checkbox. */
const MenuCheckboxItem: Component<MenuCheckboxItemProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const icon = children(() => props.icon);

	// ----------------------------------------
	// Render
	return (
		<KobalteMenu.CheckboxItem
			data-menu-row
			data-menu-checkbox-item
			checked={props.checked}
			onChange={props.onChange}
			disabled={props.disabled}
			aria-disabled={props.disabled || props.unavailable ? "true" : undefined}
			closeOnSelect={props.closeOnSelect === true && !props.unavailable}
			textValue={props.textValue}
			onClick={(event) => event.stopPropagation()}
			class={menuItemClasses(props)}
		>
			<span
				class={classNames(
					"flex size-4 shrink-0 items-center justify-center rounded-sm border border-control bg-input",
					{
						"order-last":
							props.indicatorPosition === "end" ||
							(props.indicatorPosition === undefined && !!icon()),
					},
				)}
			>
				<KobalteMenu.ItemIndicator>
					<TbOutlineCheck size={12} class="text-title" aria-hidden="true" />
				</KobalteMenu.ItemIndicator>
			</span>
			{icon()}
			<span class="min-w-0 flex-1 wrap-anywhere">{props.children}</span>
		</KobalteMenu.CheckboxItem>
	);
};

export default MenuCheckboxItem;
