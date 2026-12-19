import type { JSX } from "@solidjs/web";
import { createHotkey, formatForAria } from "@tanstack/solid-hotkeys";
import type { Editor } from "@tiptap/core";
import { type Component, onSettled } from "solid-js";
import T from "@/translations";
import { shortcuts } from "@/utils/shortcuts";

/** One Tab stop for the editor's commands. Left and Right move through wrapped rows in reading order. */
const FormattingToolbar: Component<{
	editor: Editor;
	shortcut?: boolean;
	class: string;
	children: JSX.Element;
}> = (props) => {
	// ----------------------------------------
	// State & Hooks
	let root!: HTMLDivElement;
	const shortcut = shortcuts.formattingToolbar.hotkey;
	const buttons = () =>
		Array.from(root.querySelectorAll<HTMLButtonElement>("button:enabled"));
	const label = () => props.editor.view.dom.getAttribute("aria-label");

	// ----------------------------------------
	// Functions
	const sync = () => {
		const items = buttons();
		const current =
			items.find((item) => item === document.activeElement) ??
			items.find((item) => item.tabIndex === 0) ??
			items[0];
		for (const item of items) {
			const index = item === current ? 0 : -1;
			if (item.tabIndex !== index) item.tabIndex = index;
		}
		return current;
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (
			event.defaultPrevented ||
			event.ctrlKey ||
			event.metaKey ||
			event.altKey ||
			event.shiftKey
		) {
			return;
		}
		const target = event.target;
		if (!(target instanceof HTMLButtonElement) || !root.contains(target)) {
			return;
		}
		if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			props.editor.commands.focus();
			return;
		}
		const items = buttons();
		const index = items.indexOf(target);
		if (index < 0) return;
		const rtl = getComputedStyle(root).direction === "rtl";
		let next: HTMLButtonElement | undefined;
		switch (event.key) {
			case "Home":
				next = items[0];
				break;
			case "End":
				next = items.at(-1);
				break;
			case "ArrowLeft":
			case "ArrowRight": {
				const step = (event.key === "ArrowRight") !== rtl ? 1 : -1;
				next = items[(index + step + items.length) % items.length];
				break;
			}
			default:
				return;
		}
		event.preventDefault();
		next?.focus();
	};

	// ----------------------------------------
	// Effects
	createHotkey(
		() => (props.shortcut ? shortcut : null),
		() => {
			sync()?.focus();
		},
		() => ({ target: props.editor.view.dom, ignoreInputs: false }),
	);
	onSettled(() => {
		sync();
		//* Options and controls supplied in the end slot can change while the editor stays mounted.
		const observer = new MutationObserver(sync);
		observer.observe(root, {
			childList: true,
			subtree: true,
			attributeFilter: ["disabled"],
		});
		return () => observer.disconnect();
	});

	// ----------------------------------------
	// Render
	return (
		<div
			ref={root}
			role="toolbar"
			tabindex={-1}
			aria-label={
				label()
					? T()("editor.rich.text.toolbar.field", { field: label() ?? "" })
					: T()("editor.rich.text.toolbar")
			}
			aria-keyshortcuts={props.shortcut ? formatForAria(shortcut) : undefined}
			class={props.class}
			onFocusIn={sync}
			onKeyDown={onKeyDown}
		>
			{props.children}
		</div>
	);
};
export default FormattingToolbar;
