/** Start Tab at the first item, including when a popover's items are still loading. */
export const focusPanel = (event: Event) => {
	if (!(event.currentTarget instanceof HTMLElement)) return;
	event.preventDefault();
	event.currentTarget.focus({ preventScroll: true });
};
