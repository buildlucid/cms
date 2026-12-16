import { DropdownMenu as KobalteMenu } from "@kobalte/core/dropdown-menu";
import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import { type Component, createMemo, onCleanup } from "solid-js";
import { createMenuFocus } from "@/components/Menu/createMenuFocus";
import { MenuContext } from "@/components/Menu/MenuContext";
import { menuPanelClasses } from "@/components/Menu/panelClasses";
import { useLayer } from "@/hooks/useLayer/useLayer";

export interface MenuContentProps {
	matchTriggerWidth?: boolean;
	/** Use a dialog around the menu when other controls share the panel. */
	role?: "dialog" | "menu";
	ref?: (element: HTMLElement) => void;
	/** Keep focus on the page when a non-modal menu opens on hover. */
	preserveFocus?: boolean;
	onOpenAutoFocus?: (event: Event) => void;
	onPointerEnter?: (event: PointerEvent) => void;
	onPointerLeave?: (event: PointerEvent) => void;
	/**
	 * Caps the height at 15rem for long lists.
	 */
	compact?: boolean;
	/** Shows a line between adjacent items. Use Menu.Separator for groups. @default false */
	dividers?: boolean;
	class?: string;
	children: JSX.Element;
}

/** The menu panel that holds the items. */
const MenuContent: Component<MenuContentProps> = (props) => (
	<KobalteMenu.Portal>
		<MenuPanel {...props} />
	</KobalteMenu.Portal>
);

/** Each opening owns its pending pointer and focus work until the portal closes. */
const MenuPanel: Component<MenuContentProps> = (props) => {
	// ----------------------------------------
	// State & Hooks
	const layer = useLayer();
	let panel: HTMLElement | undefined;
	let restoreFocus = false;
	//* A quick reopen can reuse the panel during its exit animation.
	const onReopen = new MutationObserver(() => {
		if (!panel?.hasAttribute("data-expanded")) return;
		restoreFocus = false;
		panel.inert = false;
	});
	const dividers = createMemo(() => props.dividers === true);

	// ----------------------------------------
	// Functions
	const trigger = () => {
		const id = panel?.getAttribute("aria-labelledby");
		return id ? document.getElementById(id) : null;
	};
	const onTab = (event: KeyboardEvent) => {
		//* A searchable dialog owns its internal tab order. Menus resume native
		//* tabbing beside their trigger, even when the item lives in another portal.
		if (props.role === "dialog") return;
		const button = trigger();
		if (!button || button.closest('[inert], [aria-hidden="true"]')) return;
		event.stopPropagation();
		button.focus({ preventScroll: true });
	};
	const keepMenuFocus = createMenuFocus(onTab);
	const focusTrigger = () => {
		if (!panel || props.preserveFocus) return;
		trigger()?.focus({ preventScroll: true });
		//* A menu can still be waiting to focus its first item while it animates out.
		panel.inert = true;
	};
	const onEscape = () => {
		restoreFocus = !props.preserveFocus;
	};

	// ----------------------------------------
	// Effects
	//* Wait for the panel to close so deferred item focus cannot take focus back.
	onCleanup(() => {
		onReopen.disconnect();
		if (restoreFocus) focusTrigger();
	});

	// ----------------------------------------
	// Render
	return (
		<MenuContext value={{ dividers, onEscape, onTab, focusTrigger }}>
			<KobalteMenu.Content
				ref={(element) => {
					keepMenuFocus(element);
					panel = element;
					onReopen.observe(element, { attributeFilter: ["data-expanded"] });
					props.ref?.(element);
				}}
				role={props.role ?? "menu"}
				onEscapeKeyDown={onEscape}
				{...(props.preserveFocus ? { tabindex: undefined } : {})}
				onOpenAutoFocus={props.onOpenAutoFocus}
				onPointerEnter={props.onPointerEnter}
				onPointerLeave={props.onPointerLeave}
				data-menu-content
				//* Keep the portal in the accessibility tree when a drawer hides its siblings.
				data-kb-top-layer
				data-prevent-dialog-dismiss
				class={classNames(
					menuPanelClasses({ compact: props.compact, dividers: dividers() }),
					props.class,
				)}
				style={{
					width: props.matchTriggerWidth
						? "var(--kb-popper-anchor-width)"
						: undefined,
					"z-index": layer ? layer() + 1 : undefined,
				}}
			>
				{props.children}
			</KobalteMenu.Content>
		</MenuContext>
	);
};

export default MenuContent;
