import { prefersReducedMotion } from "./motion";

const rendered = (selector: string, timeout: number) =>
	new Promise<void>((resolve) => {
		if (document.querySelector(selector)) {
			resolve();
			return;
		}
		const done = () => {
			observer.disconnect();
			clearTimeout(timer);
			resolve();
		};
		// oxlint-disable-next-line lucid/comments -- no animation frames while rendering is paused
		// Rendering is paused during the update, so animation frames never run; observe mutations instead.
		const observer = new MutationObserver(() => {
			if (document.querySelector(selector)) done();
		});
		const timer = setTimeout(done, timeout);
		observer.observe(document.body, { childList: true, subtree: true });
	});

/**
 * Runs an update, such as a navigation, inside a view transition, so elements
 * sharing a `view-transition-name` animate to their new place. It waits until
 * an element matching `ready` renders, or `timeout` passes. Without support, or
 * with reduced motion, it just runs the update.
 */
export const startViewTransition = (
	update: () => void,
	options: { ready: string; timeout?: number },
) => {
	if (!("startViewTransition" in document) || prefersReducedMotion()) {
		update();
		return;
	}
	document.startViewTransition(() => {
		update();
		return rendered(options.ready, options.timeout ?? 300);
	});
};
