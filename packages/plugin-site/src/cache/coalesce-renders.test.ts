import { describe, expect, test, vi } from "vitest";
import { STORED_RENDER_TIMEOUT_MS } from "../constants.js";
import coalesceRenders from "./coalesce-renders.js";

const page = {
	body: "<h1>Home</h1>",
	contentType: "text/html",
	tokens: {},
	expiresAt: Date.now() + 60000,
};

describe("coalesceRenders", () => {
	test("renders a page once while requests for it overlap, then again afterwards", async () => {
		const finishes: Array<() => void> = [];
		const render = vi.fn(
			() =>
				new Promise<typeof page>((resolve) => {
					finishes.push(() => resolve(page));
				}),
		);

		const first = coalesceRenders("home", render);
		const second = coalesceRenders("home", render);
		const other = coalesceRenders("about", render);
		expect(render).toHaveBeenCalledTimes(2);

		for (const finish of finishes) finish();
		await expect(first).resolves.toBe(page);
		await expect(second).resolves.toBe(page);
		await expect(other).resolves.toBe(page);

		void coalesceRenders("home", render);
		expect(render).toHaveBeenCalledTimes(3);
	});

	test("releases waiters to render independently when a service calls noStore", async () => {
		const pending = Promise.withResolvers<typeof page>();
		const ready = Promise.withResolvers<() => void>();
		const first = coalesceRenders("account", (_signal, stopSharing) => {
			ready.resolve(stopSharing);
			return pending.promise;
		});
		const other = coalesceRenders("account", async () => ({
			...page,
			body: "second visitor",
		}));
		const stopSharing = await ready.promise;
		stopSharing();
		expect((await other).body).toBe("second visitor");
		pending.resolve({ ...page, body: "first visitor" });
		expect((await first).body).toBe("first visitor");
	});

	test("lets every waiting request see a failed render, then tries again", async () => {
		const render = vi
			.fn<() => Promise<typeof page>>()
			.mockRejectedValueOnce(new Error("Boom"))
			.mockResolvedValueOnce(page);

		const first = coalesceRenders("blog", render);
		const second = coalesceRenders("blog", render);
		await expect(first).rejects.toThrow("Boom");
		await expect(second).rejects.toThrow("Boom");

		await expect(coalesceRenders("blog", render)).resolves.toBe(page);
	});

	test("aborts and fails a render that runs out of time, then tries again", async () => {
		vi.useFakeTimers();
		try {
			const signals: AbortSignal[] = [];
			const render = vi.fn((signal: AbortSignal) => {
				signals.push(signal);
				return new Promise<typeof page>(() => {});
			});

			const failed = expect(coalesceRenders("slow", render)).rejects.toThrow(
				"took longer",
			);
			await vi.advanceTimersByTimeAsync(STORED_RENDER_TIMEOUT_MS);
			await failed;
			expect(signals[0]?.aborted).toBe(true);

			void coalesceRenders("slow", render);
			expect(render).toHaveBeenCalledTimes(2);
		} finally {
			vi.useRealTimers();
		}
	});

	test("renders again when an earlier render outlived its time limit without failing", () => {
		vi.useFakeTimers();
		try {
			const render = vi.fn(() => new Promise<typeof page>(() => {}));

			void coalesceRenders("stranded", render);
			vi.setSystemTime(Date.now() + STORED_RENDER_TIMEOUT_MS);
			void coalesceRenders("stranded", render);

			expect(render).toHaveBeenCalledTimes(2);
		} finally {
			vi.useRealTimers();
		}
	});
});
