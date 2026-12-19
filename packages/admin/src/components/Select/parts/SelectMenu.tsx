import type { JSX } from "@solidjs/web";
import { type Component, Show } from "solid-js";
import Menu from "@/components/Menu/Menu";
import T from "@/translations";
import type { SelectSearch } from "../Select";
import SelectSearchInput from "./SelectSearchInput";

/** A search box and the menu it filters are siblings in the same popover. */
const SelectMenu: Component<{
	id: string;
	search?: SelectSearch;
	empty: boolean;
	children: JSX.Element;
}> = (props) => {
	// ----------------------------------------
	// Functions
	const setupMenu = (panel: HTMLElement) => {
		if (!props.search) return;
		const search = () => panel.querySelector("input");
		//* Kobalte first focuses the panel or a row. On touch, wait for a tap to open the keyboard.
		if (window.matchMedia("(pointer: fine)").matches) {
			panel.addEventListener(
				"focusin",
				() => search()?.focus({ preventScroll: true }),
				{ once: true },
			);
		}

		panel.addEventListener(
			"keydown",
			(event) => {
				if (
					event.key !== "Tab" &&
					event.key !== "ArrowUp" &&
					event.key !== "ArrowDown"
				) {
					return;
				}
				const input = search();
				if (!input) return;
				const inOptions =
					event.target instanceof Element &&
					event.target.closest("[data-menu-row]");
				const rows = panel.querySelectorAll<HTMLElement>(
					"[data-menu-row]:not([aria-disabled=true])",
				);

				if (event.key === "Tab") {
					//* Use native tab order inside the search controls, then continue from the
					//* trigger because the menu is portaled to the end of the document.
					if (!inOptions) {
						const canGoBack = event.target !== input;
						const canGoForward =
							rows.length > 0 ||
							(event.target === input &&
								panel.querySelector("[data-select-search] button"));
						if (event.shiftKey ? canGoBack : canGoForward) return;
					}
					event.stopPropagation();
					if (event.shiftKey && inOptions) {
						event.preventDefault();
						input.focus();
					} else {
						document.getElementById(props.id)?.focus({ preventScroll: true });
					}
					return;
				}

				const up = event.key === "ArrowUp";
				if (inOptions && !(up && inOptions === rows[0])) return;
				event.preventDefault();
				event.stopPropagation();
				if (inOptions) input.focus();
				else rows[up ? rows.length - 1 : 0]?.focus();
			},
			true,
		);
	};

	const emptyMessage = () => {
		if (props.search?.loading) return T()("common.loading");
		return T()(
			props.search?.value
				? "empty.states.search.no.results"
				: "empty.states.options",
		);
	};

	// ----------------------------------------
	// Render
	return (
		<Menu.Content
			ref={setupMenu}
			role={props.search ? "dialog" : "menu"}
			matchTriggerWidth
			compact
			class={
				props.search ? "z-70 scroll-pt-12 pointer-coarse:scroll-pt-14" : "z-70"
			}
		>
			<Show
				when={props.search}
				fallback={
					<Show
						when={!props.empty}
						fallback={<Menu.Item disabled>{emptyMessage()}</Menu.Item>}
					>
						{props.children}
					</Show>
				}
			>
				{(search) => (
					<>
						<SelectSearchInput search={search()} />
						<Show
							when={!props.empty}
							fallback={
								<p role="status" class="px-2 py-1 text-sm text-body">
									{emptyMessage()}
								</p>
							}
						>
							<div role="menu" aria-labelledby={props.id}>
								{props.children}
							</div>
						</Show>
					</>
				)}
			</Show>
		</Menu.Content>
	);
};
export default SelectMenu;
