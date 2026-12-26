import { createSignal } from "solid-js";
import { createMenuAim } from "./menuAim";

/** Track the open submenu and keep focus on its trigger while the pointer moves toward it. */
export const createMenuFocus = (onTab: (event: KeyboardEvent) => void) => {
	const aim = createMenuAim();
	const [activeSub, setActiveSub] = createSignal<symbol>();
	const bind = (panel: HTMLElement) => {
		panel.addEventListener("focusin", (event) => {
			if (
				event.target instanceof HTMLElement &&
				event.target.matches("[data-menu-row]:not([data-menu-sub-trigger])")
			) {
				setActiveSub(undefined);
			}
		});
		panel.addEventListener(
			"keydown",
			(event) => {
				aim.reset();
				if (event.key === "Tab" && !event.defaultPrevented) onTab(event);
			},
			true,
		);
		panel.addEventListener("pointerdown", aim.reset, true);
		panel.addEventListener(
			"pointermove",
			(event) => {
				if (
					event.pointerType !== "mouse" ||
					!(event.target instanceof Element)
				) {
					return;
				}
				const row = event.target.closest<HTMLElement>("[data-menu-row]");
				if (!row) return;
				const focus = () => {
					if (!row.hasAttribute("data-disabled")) {
						row.focus({ preventScroll: true });
					}
				};
				if (aim.defer(event, row, focus)) event.preventDefault();
			},
			true,
		);

		panel.addEventListener(
			"pointerleave",
			(event) => {
				if (event.pointerType !== "mouse") return;
				if (event.target === panel) aim.reset();
				if (
					event.target instanceof HTMLElement &&
					event.target.hasAttribute("data-menu-row")
				) {
					event.stopPropagation();
				}
			},
			true,
		);
	};
	return { bind, activeSub, setActiveSub };
};
