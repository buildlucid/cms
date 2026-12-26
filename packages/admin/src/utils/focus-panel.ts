/** Start Tab at the first item unless focus already moved to a control inside the panel. */
export const focusPanel = (event: Event) => {
	if (!(event.currentTarget instanceof HTMLElement)) return;
	event.preventDefault();
	if (!event.currentTarget.contains(document.activeElement)) {
		event.currentTarget.focus({ preventScroll: true });
	}
};
