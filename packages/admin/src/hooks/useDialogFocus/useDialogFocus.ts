import { createEffect } from "solid-js";
import { initialField } from "@/utils/focus-field";

/** Toast actions and portaled menus are outside the dialog in the DOM. Using either keeps the dialog open. */
export const preventDialogDismiss = (event: Event) => {
	if (
		event.target instanceof Element &&
		event.target.closest("[data-prevent-dialog-dismiss]")
	) {
		event.preventDefault();
		event.stopPropagation();
	}
};

/** Start at an explicit action or the first editable field in view. Keep touch keyboards closed. */
const initialTarget = (panel: HTMLElement) => {
	const content =
		panel.querySelector<HTMLElement>("[data-modal-content]") ?? panel;
	const footer = content.querySelector(
		"[data-modal-footer], [data-drawer-footer]",
	);
	const bounds = content.getBoundingClientRect();
	const bottom = footer?.getBoundingClientRect().top ?? bounds.bottom;
	const action = content.querySelector<HTMLElement>(
		"[data-dialog-focus]:not(:disabled)",
	);
	const close = content.querySelector<HTMLElement>(
		"[data-dialog-close-button]",
	);
	return action ?? initialField(content, { top: bounds.top, bottom }) ?? close;
};

const canFocus = (target: HTMLElement) =>
	target.isConnected && !target.closest('[inert], [aria-hidden="true"]');

const focusFallback = (target: HTMLElement) => {
	if (!canFocus(target)) return;
	target.focus({ preventScroll: true });
	if (target.matches(":focus-visible")) {
		target.scrollIntoView({ block: "nearest", inline: "nearest" });
	}
};

/** The list can finish refetching after focus returns. Removing a focused node doesn't always fire blur. */
const watchOpener = (opener: HTMLElement, fallback: HTMLElement) => {
	const page = opener.closest("[data-page-layout-root]");
	if (!page || document.activeElement !== opener) return;
	const check = () => {
		if (opener.isConnected && document.activeElement === opener) return;
		observer.disconnect();
		opener.removeEventListener("blur", onBlur);
		if (!opener.isConnected && document.activeElement === document.body) {
			focusFallback(fallback);
		}
	};
	const onBlur = () => queueMicrotask(check);
	const observer = new MutationObserver(check);
	observer.observe(page, { childList: true, subtree: true });
	opener.addEventListener("blur", onBlur);
};

/** Controlled dialogs remember their opener and move focus once, even when the body loads later. */
export const useDialogFocus = (props: {
	open: boolean;
	loading?: boolean;
	onOpenAutoFocus?: (event: Event) => void;
}) => {
	let opener: HTMLElement | undefined;
	let picker: HTMLElement | null | undefined;
	let fallback: HTMLElement | null | undefined;
	let pending: HTMLElement | undefined;

	createEffect(
		() => props.open,
		(open, wasOpen) => {
			//* Changing the active item can recompute `open` while the same dialog is still shown.
			if (open && wasOpen) return;
			pending = undefined;
			if (!open) return;
			const active = document.activeElement;
			opener =
				active instanceof HTMLElement && active !== document.body
					? active
					: undefined;
			picker = opener?.closest<HTMLElement>("[data-picker-field]");
			fallback = opener
				?.closest("[data-page-layout-root]")
				?.querySelector<HTMLElement>("[data-dialog-return]");
		},
	);

	createEffect(
		() => props.loading,
		(loading) => {
			if (loading || !pending) return;
			if (document.activeElement === pending) {
				initialTarget(pending)?.focus({ preventScroll: true });
			}
			pending = undefined;
		},
	);

	const onOpenAutoFocus = (event: Event) => {
		const panel = event.currentTarget;
		if (!(panel instanceof HTMLElement)) return;
		//* The focus trap runs after paint. A quick click or a nested dialog may have moved focus already.
		if (
			!props.open ||
			panel.closest("[aria-hidden=true]") ||
			panel.contains(document.activeElement)
		) {
			event.preventDefault();
			return;
		}
		props.onOpenAutoFocus?.(event);
		if (event.defaultPrevented) return;
		if (props.loading) {
			event.preventDefault();
			pending = panel;
			panel.focus({ preventScroll: true });
			return;
		}
		const target = initialTarget(panel);
		if (!target) return;
		event.preventDefault();
		target.focus({ preventScroll: true });
	};

	const onCloseAutoFocus = (event: Event) => {
		//* A new dialog or the page the user navigated to may already have taken focus.
		const active = document.activeElement;
		const panel = event.currentTarget;
		const focusInside = panel instanceof HTMLElement && panel.contains(active);
		if (active && active !== document.body && !focusInside) {
			event.preventDefault();
			return;
		}

		//* Picking a value can replace Select with Edit. A successful action can remove a row or selection bar.
		const target =
			opener?.isConnected && !opener.matches(":disabled")
				? opener
				: picker?.querySelector<HTMLElement>("[data-field-action]:enabled");
		if (!target) {
			if (fallback) focusFallback(fallback);
			return;
		}
		if (!canFocus(target)) return;
		target.focus({ preventScroll: true });
		if (picker?.contains(target)) {
			target.scrollIntoView({ block: "nearest", inline: "nearest" });
		} else if (fallback && target !== fallback) {
			watchOpener(target, fallback);
		}
	};

	return { onOpenAutoFocus, onCloseAutoFocus };
};
