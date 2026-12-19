import { DropdownMenu as KobalteMenu } from "@kobalte/core/dropdown-menu";
import type { JSX } from "@solidjs/web";
import { TbOutlineChevronRight } from "solid-icons/tb";
import { type Component, createSignal, flush, useContext } from "solid-js";
import { createMenuFocus } from "@/components/Menu/createMenuFocus";
import {
	type MenuItemVariant,
	menuItemClasses,
} from "@/components/Menu/itemClasses";
import { MenuContext } from "@/components/Menu/MenuContext";
import { menuPanelClasses } from "@/components/Menu/panelClasses";
import { useLayer } from "@/hooks/useLayer/useLayer";

export interface MenuSubProps {
	label: string;
	icon?: JSX.Element;
	/** Content shown at the end of the trigger, such as the current value. */
	end?: JSX.Element;
	variant?: MenuItemVariant;
	disabled?: boolean;
	/** Looks disabled but can still be opened. */
	unavailable?: boolean;
	/** Applied to the trigger. */
	class?: string;
	children: JSX.Element;
}

/** A nested menu, opened from an item in the parent menu. */
const MenuSub: Component<MenuSubProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const layer = useLayer();
	const menu = useContext(MenuContext);
	const keepMenuFocus = createMenuFocus(menu.onTab);
	const [open, setOpen] = createSignal(false);
	const [mounted, setMounted] = createSignal(false);
	let content: HTMLElement | undefined;

	// ----------------------------------------
	// Render
	return (
		<KobalteMenu.Sub open={open()} onOpenChange={setOpen} gutter={8} overlap>
			<KobalteMenu.SubTrigger
				//* Register the label once the trigger is mounted so Kobalte orders it among its siblings.
				ref={() => {
					setMounted(true);
				}}
				textValue={mounted() ? props.label : undefined}
				data-menu-row
				data-menu-sub-trigger
				onPointerMove={(event) => {
					if (
						props.disabled ||
						event.pointerType !== "mouse" ||
						event.defaultPrevented
					) {
						return;
					}
					//* Open on focus without queuing a delayed hover that could undo ArrowLeft.
					event.preventDefault();
					event.currentTarget.focus({ preventScroll: true });
					setOpen(true);
				}}
				onFocusIn={(event: FocusEvent) => {
					if (props.disabled) return;
					if (
						event.relatedTarget instanceof Node &&
						content?.contains(event.relatedTarget)
					) {
						//* Commit the trigger's focused key before the parent chooses a default row.
						flush();
						return;
					}
					setOpen(true);
				}}
				disabled={props.disabled}
				onClick={(event) => {
					event.stopPropagation();
					if (!props.disabled) setOpen(true);
				}}
				class={menuItemClasses(props)}
			>
				{props.icon}
				<span class="min-w-0 flex-1 wrap-anywhere">{props.label}</span>
				{props.end}
				<TbOutlineChevronRight
					size={14}
					class="shrink-0 text-icon rtl:rotate-180"
				/>
			</KobalteMenu.SubTrigger>
			<KobalteMenu.Portal>
				<KobalteMenu.SubContent
					data-menu-sub-content
					onEscapeKeyDown={menu.onEscape}
					ref={(element) => {
						content = element;
						keepMenuFocus(element);
					}}
					//* Opening reveals the choices. Right or Enter moves focus into them.
					tabindex={undefined}
					//* Keep the portal in the accessibility tree when a drawer hides its siblings.
					data-kb-top-layer
					data-prevent-dialog-dismiss
					class={menuPanelClasses({ dividers: menu.dividers() })}
					style={{ "z-index": layer ? layer() + 1 : undefined }}
				>
					{props.children}
				</KobalteMenu.SubContent>
			</KobalteMenu.Portal>
		</KobalteMenu.Sub>
	);
};

export default MenuSub;
