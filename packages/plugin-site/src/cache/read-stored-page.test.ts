import {
	contentCacheTags,
	invalidateCacheTags,
} from "@lucidcms/core/extension";
import type { ServiceContext } from "@lucidcms/core/types";
import { describe, expect, test, vi } from "vitest";
import { STORE_CACHE_TAG } from "../constants.js";
import readStoredPage from "./read-stored-page.js";
import trackContentReads from "./track-content-reads.js";

const fixture = () => {
	const store = new Map<string, unknown>();
	const request = () =>
		({
			db: { adapter: {} },
			kv: {
				get: async (_context: unknown, { key }: { key: string }) =>
					store.get(key) ?? null,
				getMany: async (
					_context: unknown,
					{ keys }: { keys: { key: string }[] },
				) => keys.map(({ key }) => ({ key, value: store.get(key) ?? null })),
				setMany: async (
					_context: unknown,
					{ items }: { items: { key: string; value: unknown }[] },
				) => {
					for (const { key, value } of items) store.set(key, value);
				},
			},
		}) as unknown as ServiceContext;
	const save = (tokens: Record<string, string> | null) => {
		if (!tokens) throw new Error("Expected a cacheable page");
		store.set("home", {
			body: "<h1>Home</h1>",
			contentType: "text/html; charset=utf-8",
			tokens,
			expiresAt: Date.now() + 60000,
		});
	};
	return {
		request,
		save,
		read: () => readStoredPage(request(), "home"),
		invalidate: (...tags: string[]) => invalidateCacheTags(request(), tags),
	};
};

describe("stored pages", () => {
	test.each([
		contentCacheTags.version("page", "production"),
		contentCacheTags.everyVersion("page"),
		contentCacheTags.media,
		"catalog:prices",
	])("go stale when the page's %s dependency changes", async (tag) => {
		const { request, save, read, invalidate } = fixture();
		const tracked = await trackContentReads(request(), "kv", vi.fn());
		await tracked.cache.tag(
			contentCacheTags.version("page", "production"),
			contentCacheTags.everyVersion("page"),
			contentCacheTags.media,
			"catalog:prices",
		);
		save(await tracked.getTokens());
		await invalidate(contentCacheTags.version("page", "latest"));
		expect(await read()).not.toBeNull();
		await invalidate(tag);
		expect(await read()).toBeNull();
	});

	test("keep the original token when content changes between two reads", async () => {
		const { request, save, read, invalidate } = fixture();
		const tracked = await trackContentReads(request(), "kv", vi.fn());
		await tracked.cache.tag("catalog:prices");
		await invalidate("catalog:prices");
		await tracked.cache.tag("catalog:prices");
		save(await tracked.getTokens());
		expect(await read()).toBeNull();
	});

	test("go stale when the site cache is cleared, even without content reads", async () => {
		const { request, save, read, invalidate } = fixture();
		const tracked = await trackContentReads(request(), "kv", vi.fn());
		save(await tracked.getTokens());
		expect(await read()).not.toBeNull();
		await invalidate(STORE_CACHE_TAG);
		expect(await read()).toBeNull();
	});

	test("cannot be cached if a service handles a failed token lookup", async () => {
		const context = fixture().request();
		const onNoStore = vi.fn();
		const tracked = await trackContentReads(context, "kv", onNoStore);
		vi.spyOn(context.kv, "getMany").mockRejectedValue(
			new Error("KV unavailable"),
		);
		await expect(tracked.cache.tag("catalog")).rejects.toThrow(
			"KV unavailable",
		);
		expect(await tracked.getTokens()).toBeNull();
		expect(onNoStore).toHaveBeenCalledOnce();
	});
});
