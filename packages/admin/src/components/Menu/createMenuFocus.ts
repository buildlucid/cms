import { createMenuAim } from "./menuAim";

/** Keep focus on the last row while the pointer is between items or on its way to a submenu. */
export const createMenuFocus = (onTab: (event: KeyboardEvent) => void) => {
	const aim = createMenuAim();
	return (panel: HTMLElement) => {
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
				//* Avoid the default focus reset and fixed submenu timeout on leaving a row.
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
};
