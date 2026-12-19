import { expect, test, vi } from "vitest";
import bufferPage from "./buffer-page.js";

test("a large chunk falls back to streaming without losing the rest of the page", async () => {
	const limit = 256 * 1024;
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(new Uint8Array(limit));
			controller.enqueue(Uint8Array.of(1));
			controller.enqueue(Uint8Array.of(2));
			controller.close();
		},
	});
	const result = await bufferPage(body, new AbortController().signal, 500);
	expect(result.complete).toBe(false);
	const bytes = await new Response(result.body).bytes();
	expect(bytes.length).toBe(limit + 2);
	expect(bytes.slice(-2)).toEqual(Uint8Array.of(1, 2));
});

test("disconnecting while waiting for a component cancels its reader", async () => {
	const controller = new AbortController();
	const cancel = vi.fn();
	const pending = bufferPage(
		new ReadableStream({ cancel }),
		controller.signal,
		500,
	);
	controller.abort();
	await expect(pending).rejects.toThrow("abort");
	expect(cancel).toHaveBeenCalledOnce();
});

test("a render failure propagates before the page can be cached", async () => {
	const body = new ReadableStream<Uint8Array>({
		pull(controller) {
			controller.error(new Error("failed to render"));
		},
	});
	await expect(
		bufferPage(body, new AbortController().signal, 500),
	).rejects.toThrow("failed to render");
});
