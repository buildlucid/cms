import { expect, test } from "vitest";
import keepOutOfSharedCache from "./keep-out-of-shared-cache.js";
import {
	getSharedCacheMark,
	SHARED_CACHE_MARK_HEADER,
} from "./shared-cache-mark.js";

const HEADER = "Cloudflare-CDN-Cache-Control";

test("keeps GET responses out of Workers Cache unless Lucid marked them for it", () => {
	const get = new Request("https://cms.example.com/api/v1/media");

	const unmarked = keepOutOfSharedCache(get, new Response("{}"));
	const shared = keepOutOfSharedCache(
		get,
		new Response("{}", {
			headers: {
				[HEADER]: "public, max-age=60",
				[SHARED_CACHE_MARK_HEADER]: getSharedCacheMark(),
			},
		}),
	);
	const replaced = keepOutOfSharedCache(
		get,
		new Response("{}", {
			headers: {
				[HEADER]: "public, max-age=60",
				[SHARED_CACHE_MARK_HEADER]: getSharedCacheMark(),
				"Cache-Control": "private, no-store",
			},
		}),
	);
	const forwarded = keepOutOfSharedCache(
		get,
		new Response("{}", {
			headers: {
				"CDN-Cache-Control": "public, max-age=3600",
				"Cache-Tag": "lucid:content-media",
				[SHARED_CACHE_MARK_HEADER]: "guessed",
			},
		}),
	);
	const redirect = keepOutOfSharedCache(
		get,
		Response.redirect("https://cms.example.com/admin", 302),
	);

	expect(unmarked.headers.get(HEADER)).toBe("no-store");
	expect(shared.headers.get(HEADER)).toBe("public, max-age=60");
	expect(shared.headers.has(SHARED_CACHE_MARK_HEADER)).toBe(false);
	expect(replaced.headers.get(HEADER)).toBe("no-store");
	expect(forwarded.headers.get(HEADER)).toBe("no-store");
	expect(redirect.status).toBe(302);
	expect(redirect.headers.get(HEADER)).toBe("no-store");
});

test("leaves responses to other methods alone, as Workers Cache only keeps GET and HEAD", () => {
	const response = keepOutOfSharedCache(
		new Request("https://cms.example.com/api/v1/media", { method: "POST" }),
		new Response("{}"),
	);

	expect(response.headers.has(HEADER)).toBe(false);
});

test("does not cache a page if the framework's tags take it over the limit", () => {
	const response = keepOutOfSharedCache(
		new Request("https://example.com/"),
		new Response("page", {
			headers: {
				[HEADER]: "public, max-age=60",
				"Cache-Tag": [
					"lucid:all",
					...Array.from({ length: 1000 }, (_, i) => `post-${i}`),
				].join(","),
			},
		}),
		"host",
	);
	expect(response.headers.get(HEADER)).toBe("no-store");
	expect(response.headers.has("Cache-Tag")).toBe(false);
});
