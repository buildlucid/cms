import type { ServiceContext } from "@lucidcms/core/types";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const workers = vi.hoisted(() => ({
	exports: {
		default: { lucidPurgeCache: vi.fn<(tags: string[]) => Promise<void>>() },
	},
	cache: {
		purge: vi.fn<
			(options: { tags: string[] }) => Promise<{
				success: boolean;
				errors: Array<{ code: number; message: string }>;
			}>
		>(),
	},
	waitUntil: vi.fn<(promise: Promise<unknown>) => void>(),
}));
vi.mock("cloudflare:workers", () => workers);

const {
	default: workersCache,
	lucidPurgeCache,
	remoteWorkersCache,
} = await import("./workers-cache.js");

const context = {} as ServiceContext;

beforeEach(() => {
	vi.useFakeTimers();
	workers.exports.default.lucidPurgeCache.mockImplementation(lucidPurgeCache);
	workers.cache.purge.mockResolvedValue({ success: true, errors: [] });
});
afterEach(() => {
	vi.useRealTimers();
	vi.clearAllMocks();
});

test("tags responses for Workers Cache and keeps them for the policy's lifetime", () => {
	expect(
		workersCache.headers(context, {
			ttlSeconds: 86_400,
			tags: ["content-media"],
		}),
	).toEqual({
		"Cloudflare-CDN-Cache-Control": "public, max-age=86400",
		"Cache-Tag": "lucid:all,lucid:content-media",
		"Lucid-Shared-Cache": expect.any(String),
	});
});

test("a render that outlives the second purge cannot refill the cache", () => {
	const policy = {
		tags: ["site"],
		ttlSeconds: 60,
		renderStartedAt: Date.now(),
	};
	vi.advanceTimersByTime(10_000);
	expect(workersCache.headers(context, policy)).toEqual({
		"Cloudflare-CDN-Cache-Control": "no-store",
	});
});

test.each(["tag,other", "tag with spaces", "é", "x".repeat(1024)])(
	"doesn't cache responses with a tag Cloudflare would split or drop",
	(tag) => {
		expect(
			workersCache.headers(context, { ttlSeconds: 60, tags: ["media", tag] }),
		).toEqual({ "Cloudflare-CDN-Cache-Control": "no-store" });
	},
);

test("a large batch purges only Lucid responses in one request", async () => {
	await lucidPurgeCache(Array.from({ length: 101 }, (_, id) => `item-${id}`));
	expect(workers.cache.purge).toHaveBeenCalledExactlyOnceWith({
		tags: ["lucid:all"],
	});
});

test("local writes under --remote only purge the deployed Worker", async () => {
	const purge = vi.fn();
	const remote = {
		...context,
		env: { LUCID_WORKERS_CACHE: { lucidPurgeCache: purge } },
	};
	const policy = { tags: ["site"], ttlSeconds: 60 };
	expect(remoteWorkersCache.headers(remote, policy)).toEqual({});
	await remoteWorkersCache.purge(remote, policy);
	expect(purge).toHaveBeenCalledExactlyOnceWith(["site"]);
	expect(workers.exports.default.lucidPurgeCache).not.toHaveBeenCalled();
});

test("the default entrypoint purges again after in-flight responses finish", async () => {
	await workersCache.purge(context, { tags: ["content-media"] });

	expect(workers.cache.purge).toHaveBeenCalledExactlyOnceWith({
		tags: ["lucid:content-media"],
	});
	const repeat = workers.waitUntil.mock.calls[0]?.[0];
	await vi.advanceTimersByTimeAsync(10_000);
	await repeat;
	expect(
		workers.exports.default.lucidPurgeCache,
	).toHaveBeenCalledExactlyOnceWith(["content-media"]);
	expect(workers.cache.purge).toHaveBeenCalledTimes(2);
});

test("throws when Workers Cache refuses a purge, still trying it again later", async () => {
	workers.cache.purge.mockResolvedValue({
		success: false,
		errors: [{ code: 429, message: "Rate limited" }],
	});

	await expect(
		workersCache.purge(context, { tags: ["content-media"] }),
	).rejects.toThrow("Rate limited");
	workers.cache.purge.mockResolvedValue({ success: true, errors: [] });
	const repeat = workers.waitUntil.mock.calls[0]?.[0];
	await vi.advanceTimersByTimeAsync(10_000);
	await repeat;

	expect(workers.cache.purge).toHaveBeenCalledTimes(2);
	expect(workers.cache.purge).toHaveBeenLastCalledWith({
		tags: ["lucid:content-media"],
	});
});
