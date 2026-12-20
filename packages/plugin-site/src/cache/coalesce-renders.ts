import { STORED_RENDER_TIMEOUT_MS } from "../constants.js";
import type { RenderedPage } from "./render-stored-page.js";

type Render = (
	signal: AbortSignal,
	stopSharing: () => void,
) => Promise<RenderedPage>;

const inFlight = new Map<
	string,
	{
		startedAt: number;
		page: Promise<RenderedPage>;
		privateRender: Promise<null>;
	}
>();

const renderWithTimeout = (render: Render, stopSharing: () => void) => {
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

/** Share a public render until it finishes or a service opts out. Waiters then render for themselves. */
const coalesceRenders = (
	key: string | undefined,
	render: Render,
): Promise<RenderedPage> => {
	if (key === undefined) return renderWithTimeout(render, () => {});
	const existing = inFlight.get(key);
	if (existing && Date.now() - existing.startedAt < STORED_RENDER_TIMEOUT_MS) {
		return Promise.race([existing.page, existing.privateRender]).then(
			(page) => page ?? renderWithTimeout(render, () => {}),
		);
	}

	// oxlint-disable-next-line lucid/comments -- timers may never fire on Workers
	// Workers may stop a disconnected request before its timer fires.
	for (const [runningKey, running] of inFlight) {
		if (Date.now() - running.startedAt >= STORED_RENDER_TIMEOUT_MS) {
			inFlight.delete(runningKey);
		}
	}

	const privateRender = Promise.withResolvers<null>();
	const page = renderWithTimeout(render, () =>
		privateRender.resolve(null),
	).finally(() => {
		if (inFlight.get(key) === entry) inFlight.delete(key);
	});
	const entry = {
		startedAt: Date.now(),
		page,
		privateRender: privateRender.promise,
	};
	inFlight.set(key, entry);
	return page;
};

export default coalesceRenders;
