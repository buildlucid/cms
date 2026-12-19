import { Toast } from "@kobalte/core/toast";
import { formatForAria } from "@tanstack/solid-hotkeys";
import type { Component } from "solid-js";
import T from "@/translations";
import { shortcuts } from "@/utils/shortcuts";

/** Keep feedback clear of bottom navigation, selection actions and dialog footers. */
const ToastRegion: Component = () => {
	// ----------------------------------------
	// State
	let previous: HTMLElement | undefined;

	// ----------------------------------------
	// Functions
	//* Dismissing a focused toast should not reset Tab to the start of the page.
	const restoreFocus = (list: HTMLElement) => {
		requestAnimationFrame(() => {
			const active = document.activeElement;
			if (active !== document.body && !list.contains(active)) return;
			const next = list.querySelector<HTMLElement>("[data-toast][data-opened]");
			const target = next ?? previous;
			if (
				target?.isConnected &&
				!target.closest("[inert],[aria-hidden=true]")
			) {
				target.focus({ preventScroll: true });
			}
		});
	};

	// ----------------------------------------
	// Render
	return (
		<Toast.Region
			topLayer
			aria-label={T()("toasts.region")}
			aria-keyshortcuts={formatForAria(shortcuts.focusToast.hotkey)}
		>
			<Toast.List
				as="div"
				class="pointer-events-none fixed inset-x-0 top-0 z-100 mx-auto flex max-h-dvh w-full max-w-[27rem] flex-col items-center gap-2 overflow-y-auto overscroll-contain px-3 pb-5 pt-[max(0.75rem,env(safe-area-inset-top))] outline-hidden empty:hidden md:px-6 md:pt-5"
				onFocusIn={(event) => {
					const list = event.currentTarget;
					if (
						event.relatedTarget instanceof HTMLElement &&
						!list.contains(event.relatedTarget)
					) {
						previous = event.relatedTarget;
					}
					if (event.target === list) {
						list
							.querySelector<HTMLElement>("[data-toast][data-opened]")
							?.focus({ preventScroll: true });
					}
				}}
				onKeyDown={(event) => {
					if (event.key !== "Escape") return;
					event.stopPropagation();
					restoreFocus(event.currentTarget);
				}}
				onClick={(event) => {
					if (
						event.target instanceof Element &&
						event.target.closest("button")
					) {
						restoreFocus(event.currentTarget);
					}
				}}
			/>
		</Toast.Region>
	);
};
export default ToastRegion;
