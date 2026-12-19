import type { JSX } from "@solidjs/web";
import classNames from "classnames";
import { type Component, onSettled } from "solid-js";
import ErrorMessage from "@/components/ErrorMessage/ErrorMessage";

export interface DialogFooterProps {
	/** An error shown beside the actions and announced to screen readers. */
	error?: string;
	class?: string;
	children: JSX.Element;
}

/** Keep focused fields above the sticky actions, even when a message or wrapped buttons change their height. */
const DialogFooter: Component<
	DialogFooterProps & {
		type: "modal" | "drawer";
		padding?: "sm" | "md";
	}
> = (props) => {
	// ----------------------------------------
	// State
	let footer!: HTMLDivElement;

	// ----------------------------------------
	// Effects
	onSettled(() => {
		const panel = footer.closest<HTMLElement>(
			"[data-drawer-content], [data-modal-content]",
		);
		if (!panel || typeof ResizeObserver === "undefined") return;
		//* Browsers may only scroll the caret into view when tabbing to a textarea.
		const revealFocus = () => {
			const field = document.activeElement;
			if (
				!(field instanceof HTMLElement) ||
				field === panel ||
				!field.matches(":focus-visible") ||
				!panel.contains(field) ||
				footer.contains(field) ||
				footer.style.position !== "sticky"
			) {
				return;
			}
			const rect = field.getBoundingClientRect();
			const bottom = footer.getBoundingClientRect().top - 8;
			//* A scrollable table can be taller than the viewport. Keep its visible rows still.
			if (
				rect.top < bottom &&
				rect.height > bottom - panel.getBoundingClientRect().top
			) {
				return;
			}
			if (rect.bottom > bottom) {
				field.scrollIntoView({
					block: "nearest",
					inline: "nearest",
					behavior: "instant",
				});
			}
		};
		panel.addEventListener("focusin", revealFocus);
		const observer = new ResizeObserver(() => {
			const height = footer.offsetHeight;
			//* On short screens let a tall footer scroll with the form.
			const sticky = height < panel.clientHeight / 2;
			footer.style.position = sticky ? "sticky" : "relative";
			panel.style.scrollPaddingBottom = sticky ? `${height + 12}px` : "";
			revealFocus();
		});
		observer.observe(footer);
		observer.observe(panel);
		return () => {
			panel.removeEventListener("focusin", revealFocus);
			observer.disconnect();
			panel.style.removeProperty("scroll-padding-bottom");
		};
	});

	// ----------------------------------------
	// Render
	return (
		<div
			ref={footer}
			data-footer-error={props.error ? "" : undefined}
			data-drawer-footer={props.type === "drawer" ? "" : undefined}
			data-modal-footer={props.type === "modal" ? "" : undefined}
			class={classNames(
				"@container/footer sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-card px-4 py-3 md:py-4",
				{
					"mt-4 md:mt-6": props.type === "drawer",
					"md:px-6": props.padding !== "sm",
				},
				props.class,
			)}
		>
			<ErrorMessage
				theme="basic"
				message={props.error}
				class="flex-1 text-pretty"
			/>
			{props.children}
		</div>
	);
};

export default DialogFooter;
