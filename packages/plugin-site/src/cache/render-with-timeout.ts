import { STORED_RENDER_TIMEOUT_MS } from "../constants.js";
import type { RenderedPage } from "./render-stored-page.js";

/** Renders a page to store. Calls `stopSharing` if the page turns out to be private, so other requests stop waiting for it. */
export type StoredPageRender = (
	signal: AbortSignal,
	stopSharing: () => void,
) => Promise<RenderedPage>;

/** Rejects and aborts the render once it passes the time limit for stored pages. */
const renderWithTimeout = (
	render: StoredPageRender,
	stopSharing: () => void = () => {},
) => {
	const controller = new AbortController();
	const timer = setTimeout(() => {
		controller.abort(
			new Error(
				`The stored page took longer than ${STORED_RENDER_TIMEOUT_MS / 1000} seconds to render`,
			),
		);
	}, STORED_RENDER_TIMEOUT_MS);
	const timedOut = new Promise<never>((_, reject) => {
		controller.signal.addEventListener(
			"abort",
			() => reject(controller.signal.reason),
			{ once: true },
		);
	});

	return Promise.race([
		render(controller.signal, stopSharing),
		timedOut,
	]).finally(() => {
		clearTimeout(timer);
	});
};

export default renderWithTimeout;
