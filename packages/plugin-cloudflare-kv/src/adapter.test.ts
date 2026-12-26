import { logger } from "@lucidcms/core";
import type { ServiceContext } from "@lucidcms/core/types";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import cloudflareKvAdapter from "./adapter.js";
import type { KvBinding } from "./types.js";

const put = vi.fn<KvBinding["put"]>();
const context = {
	env: {
		LUCID_KV: {
			get: vi.fn(),
			getWithMetadata: vi.fn(),
			put,
			delete: vi.fn(),
			list: vi.fn(),
		},
	},
} as unknown as ServiceContext;
const adapter = cloudflareKvAdapter({});
const rateLimited = new Error("KV PUT failed: 429 Too Many Requests");
const warn = vi.spyOn(logger, "warn").mockImplementation(() => {});

beforeEach(() => {
	vi.useFakeTimers();
	put.mockReset();
	warn.mockClear();
});

afterEach(() => {
	vi.useRealTimers();
});

test("a value with an expiry is skipped with a warning when its key is written to too often", async () => {
	put.mockRejectedValue(rateLimited);

	await adapter.set(context, { key: "page", value: 1, ttlSeconds: 60 });
	await adapter.setMany(context, {
		items: [{ key: "island", value: 2 }],
		ttlSeconds: 60,
	});

	expect(put).toHaveBeenCalledTimes(2);
	expect(warn).toHaveBeenCalledTimes(2);
});

test("a value without an expiry is written again until Cloudflare accepts it", async () => {
	put.mockRejectedValueOnce(rateLimited).mockRejectedValueOnce(rateLimited);

	const writing = adapter.setMany(context, {
		items: [{ key: "token", value: "new" }],
	});
	await vi.advanceTimersByTimeAsync(999);
	expect(put).toHaveBeenCalledTimes(1);
	await vi.runAllTimersAsync();
	await writing;

	expect(put).toHaveBeenCalledTimes(3);
	expect(put).toHaveBeenLastCalledWith("lucid:token", "new", {
		expirationTtl: undefined,
	});
	expect(warn).not.toHaveBeenCalled();
});

test("a refused value is written again after the response when the runtime allows it", async () => {
	put.mockRejectedValueOnce(rateLimited);
	const later: Promise<unknown>[] = [];

	await adapter.set(
		{ ...context, waitUntil: (work) => later.push(work) },
		{ key: "token", value: "new" },
	);
	expect(put).toHaveBeenCalledTimes(1);
	expect(later).toHaveLength(1);

	await vi.runAllTimersAsync();
	await Promise.all(later);
	expect(put).toHaveBeenCalledTimes(2);
});

test("a value newer writes keep replacing after the response is only a warning", async () => {
	put.mockRejectedValue(rateLimited);
	const later: Promise<unknown>[] = [];

	await adapter.set(
		{ ...context, waitUntil: (work) => later.push(work) },
		{ key: "token", value: "new" },
	);
	await vi.runAllTimersAsync();
	await expect(Promise.all(later)).resolves.toBeDefined();
	expect(put).toHaveBeenCalledTimes(4);
	expect(warn).toHaveBeenCalledTimes(1);
});

test("a value without an expiry that is never accepted fails", async () => {
	put.mockRejectedValue(rateLimited);

	const writing = expect(
		adapter.set(context, { key: "token", value: "new" }),
	).rejects.toThrow(rateLimited);
	await vi.runAllTimersAsync();
	await writing;

	expect(put).toHaveBeenCalledTimes(4);
});

test("any other error fails at once, with or without an expiry", async () => {
	const error = new Error("KV PUT failed: 413 Value too large");
	put.mockRejectedValue(error);

	await expect(
		adapter.set(context, { key: "page", value: 1, ttlSeconds: 60 }),
	).rejects.toThrow(error);
	await expect(
		adapter.set(context, { key: "token", value: "new" }),
	).rejects.toThrow(error);
	expect(put).toHaveBeenCalledTimes(2);
});
