import type { LucidInvocation } from "@lucidcms/core/types";
import type { APIContext } from "astro";
import { expect, test, vi } from "vitest";
import cachePage from "./cache-page.js";
import protectResponse from "./protect-response.js";
import {
	finishRequestInvocation,
	getRequestToolkit,
} from "./request-invocation.js";

const page = () => {
	const url = new URL("https://example.com/blog");
	const cache = {
		enabled: true,
		options: { maxAge: 60, tags: ["blog"] } as APIContext["cache"]["options"],
		set: vi.fn<APIContext["cache"]["set"]>((input) => {
			if (input === false) cache.options = {};
		}),
	};
	const pageCache = {
		tags: vi.fn<(tags: string[]) => string[] | undefined>((tags) => [
			"lucid:all",
			...tags,
		]),
		disable: vi.fn(),
	};
	return {
		url,
		pageCache,
		request: new Request(url),
		locals: {},
		cache,
		cookies: {
			values: [] as string[],
			*headers() {
				yield* this.values;
			},
		},
	};
};

const readFromComponent = async (
	context: ReturnType<typeof page>,
	privateRead = false,
) => {
	const getToolkit = vi.fn<LucidInvocation["getToolkit"]>();
	const host = {
		pageCache: context.pageCache,
		createInvocation: async (): Promise<LucidInvocation> => ({
			getToolkit,
			getServiceContext: vi.fn(),
			destroy: vi.fn(),
			handle: vi.fn(),
		}),
	};
	await getRequestToolkit(context, host);
	const dependencies = getToolkit.mock.lastCall?.[1];
	if (privateRead) dependencies?.noStore();
	await dependencies?.tag("posts", "media", "posts");
};

test("waits for the first toolkit read from a nested component before adding tags", async () => {
	const context = page();
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(new TextEncoder().encode("prefix"));
		},
		async pull(controller) {
			await readFromComponent(context);
			controller.enqueue(new TextEncoder().encode("suffix"));
			controller.close();
		},
	});
	const result = await cachePage(
		context,
		new Response(body),
		context.pageCache,
		Date.now(),
	);
	expect(context.cache.set).toHaveBeenCalledExactlyOnceWith({
		tags: ["lucid:all", "posts", "media"],
	});
	expect(context.pageCache.disable).not.toHaveBeenCalled();
	expect(await result.text()).toBe("prefixsuffix");
	await finishRequestInvocation(context.locals);
});

test("an uncached page starts streaming immediately", async () => {
	const context = page();
	context.cache.set(false);
	const response = new Response(new ReadableStream());
	expect(
		await cachePage(context, response, context.pageCache, Date.now()),
	).toBe(response);
	expect(response.bodyUsed).toBe(false);
	expect(context.pageCache.disable).toHaveBeenCalledOnce();
});

test("a timeout disables storage and replays the in-flight read once", async () => {
	vi.useFakeTimers();
	try {
		const context = page();
		const body = new ReadableStream<Uint8Array>({
			start(controller) {
				const encoder = new TextEncoder();
				controller.enqueue(encoder.encode("first"));
				setTimeout(() => {
					controller.enqueue(encoder.encode("last"));
					controller.close();
				}, 600);
			},
		});
		const pending = cachePage(
			context,
			new Response(body, {
				headers: {
					"Cloudflare-CDN-Cache-Control": "public, max-age=60",
				},
			}),
			context.pageCache,
			Date.now(),
		);
		await vi.advanceTimersByTimeAsync(500);
		const response = await pending;
		expect(context.cache.set).toHaveBeenCalledWith(false);
		expect(context.pageCache.disable).toHaveBeenCalledOnce();
		expect(response.headers.get("Cloudflare-CDN-Cache-Control")).toBe(
			"no-store",
		);
		await vi.advanceTimersByTimeAsync(100);
		expect(await response.text()).toBe("firstlast");
	} finally {
		vi.useRealTimers();
	}
});

test("a late cookie prevents caching", async () => {
	const context = page();
	const body = new ReadableStream<Uint8Array>({
		pull(controller) {
			context.cookies.values.push("theme=dark");
			controller.close();
		},
	});
	await cachePage(context, new Response(body), context.pageCache, Date.now());
	expect(context.cache.options).toEqual({});
});

test("a service keeps a JSON endpoint private even with explicit CDN headers", async () => {
	const context = page();
	await readFromComponent(context, true);
	const response = protectResponse(
		context,
		Response.json(
			{ draft: true },
			{
				headers: {
					"Cache-Tag": "posts",
					"Cloudflare-CDN-Cache-Control": "public, max-age=60",
				},
			},
		),
	);
	expect(response.headers.get("cache-control")).toBe("private, no-store");
	expect(response.headers.get("cloudflare-cdn-cache-control")).toBe("no-store");
	expect(response.headers.has("cache-tag")).toBe(false);
	expect(context.cache.set).toHaveBeenCalledWith(false);
	expect(context.pageCache.disable).toHaveBeenCalledOnce();
	await finishRequestInvocation(context.locals);
});

test("a service can opt out of storage during rendering", async () => {
	const context = page();
	const body = new ReadableStream<Uint8Array>({
		async pull(controller) {
			await readFromComponent(context, true);
			controller.close();
		},
	});
	const response = await cachePage(
		context,
		new Response(body),
		context.pageCache,
		Date.now(),
	);
	expect(response.headers.get("Cache-Control")).toBe("private, no-store");
	expect(context.pageCache.disable).toHaveBeenCalled();
	await finishRequestInvocation(context.locals);
});

test("keeps pages uncached when the runtime cannot purge the tags", async () => {
	const context = page();
	context.pageCache.tags.mockReturnValue(undefined);
	await readFromComponent(context);
	const response = await cachePage(
		context,
		new Response("blog", { headers: { "Cache-Tag": "blog" } }),
		context.pageCache,
		Date.now(),
	);
	expect(response.headers.has("Cache-Tag")).toBe(false);
	expect(context.pageCache.disable).toHaveBeenCalledOnce();
	await finishRequestInvocation(context.locals);
});
