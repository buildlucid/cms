import { preferredScrollBehavior } from "./motion";

/** Controls that edit a field, including selects that use a button as their trigger. */
export const fieldControlSelector = [
	"input:not([type='hidden'], [readonly])",
	"textarea:not([readonly])",
	"select",
	"[contenteditable='true']",
	"[data-select-trigger]",
	"[data-select-multiple-trigger]",
].join(",");

/** Find the first usable field without bringing up a touch keyboard. */
export const initialField = (
	root: HTMLElement,
	bounds?: { top: number; bottom: number },
) => {
	if (!window.matchMedia("(pointer: fine)").matches) return;
	const usable = (element: HTMLElement) => {
		if (
			element.matches(
				":disabled, [aria-disabled=true], input[type=file], input[type=range]",
			) ||
			element.closest(
				"[inert], [hidden], [aria-hidden=true], [data-drawer-header], [data-modal-header]",
			)
		) {
			return false;
		}
		const rect = element.getBoundingClientRect();
		return (
			rect.width > 1 &&
			rect.height > 1 &&
			(!bounds || (rect.top >= bounds.top && rect.bottom <= bounds.bottom))
		);
	};
	const first = Array.from(
		root.querySelectorAll<HTMLElement>(fieldControlSelector),
	).find(usable);
	//* A picker may start with the source or collection. Open it ready to search.
	const search = first
		?.closest("[data-query-toolbar]")
		?.querySelector<HTMLInputElement>(
			"[data-list-search] input:not([readonly])",
		);
	return search && usable(search) ? search : first;
};

const focusableSelector = [
	"input:not([disabled]):not([type='hidden'])",
	"select:not([disabled])",
	"textarea:not([disabled])",
	"button:not([disabled])",
	"[contenteditable='true']",
	"[tabindex]:not([tabindex='-1'])",
].join(",");

/** Centers the field and focuses it or its first focusable child. Used by error links. */
export const focusField = (id: string) => {
	const element = document.getElementById(id);
	if (!element) return;

	const target = element.matches(focusableSelector)
		? element
		: element.querySelector<HTMLElement>(focusableSelector);

	element.scrollIntoView({
		behavior: preferredScrollBehavior(),
		block: "center",
	});
	target?.focus({ preventScroll: true });
};
