import { invalidateCacheTags } from "@lucidcms/core/extension";
import { defineToolkit } from "@lucidcms/core/toolkit";
import type {
	HttpExtension,
	HttpExtensionPhase,
	LucidHonoGeneric,
	ResolvedLucidConfig,
	SharedCache,
	ToolkitDefinition,
} from "@lucidcms/core/types";
import { type RenderInfo, withRender } from "@lucidkiln/core";
import { Hono } from "hono";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { PLUGIN_KEY, STORE_CACHE_TAG } from "../constants.js";
import defineSiteFunction from "../functions/define-site-function.js";
import site from "../plugin.js";
import type { SitePluginOptions, SiteState } from "../types.js";

declare module "@lucidcms/core/types" {
	interface ToolkitServices {
		catalog: { price: () => Promise<number> };
	}
}

type ReadPreview = typeof import("../preview/read-preview.js").default;

const readPreview = vi.hoisted(() => vi.fn<ReadPreview>());
vi.mock("../preview/read-preview.js", () => ({ default: readPreview }));

beforeEach(() => {
	readPreview.mockReset();
	readPreview.mockResolvedValue({ preview: null });
});

const sharedCache: SharedCache = {
	headers: (_context, { ttlSeconds, tags }) => ({
		"Cloudflare-CDN-Cache-Control": `public, max-age=${ttlSeconds}`,
		"Cache-Tag": tags.join(","),
	}),
	purge: vi.fn(),
};

const templates: Record<string, string> = {
	"pages/about.kiln": "Site about",
	"pages/sitemap.xml.kiln": "<urlset>site</urlset>",
	"pages/[...slug].kiln": "Site page",
};

const phases: HttpExtensionPhase[] = [
	"beforeMiddleware",
	"afterRoutes",
	"afterSetup",
	"fallback",
];

const pluginRoutes: HttpExtension = {
	key: "other-plugin",
	phase: "afterSetup",
	register: (app) => {
		for (const path of [
			"/sitemap.xml",
			"/sitemap-page.xml",
			"/about",
			"/robots.txt",
		]) {
			app.get(path, (c) => c.text(`Plugin ${path}`));
		}
	},
};

const createKv = () => {
	const values = new Map<string, unknown>();
	return {
		key: "memory",
		get: vi.fn(async (_context: unknown, params: { key: string }) =>
			values.has(params.key) ? values.get(params.key) : null,
		),
		set: vi.fn(
			async (_context: unknown, params: { key: string; value: unknown }) => {
				values.set(params.key, params.value);
			},
		),
		setMany: vi.fn(
			async (
				_context: unknown,
				{ items }: { items: { key: string; value: unknown }[] },
			) => {
				for (const { key, value } of items) values.set(key, value);
			},
		),
		getMany: vi.fn(
			async (_context: unknown, params: { keys: Array<{ key: string }> }) =>
				params.keys.map(({ key }) => ({ key, value: values.get(key) ?? null })),
		),
	};
};

const createApp = async (
	pages = templates,
	options: {
		site?: SitePluginOptions;
		toolkit?: ToolkitDefinition;
		kv?: ReturnType<typeof createKv>;
		sharedCache?: SharedCache;
		content?: () => { generation: string; change: string };
		compiled?: boolean;
		siteUrl?: ResolvedLucidConfig["siteUrl"];
	} = {},
) => {
	const draft = {
		http: { extensions: [pluginRoutes], routes: [] },
		admin: { slots: [] },
		hooks: [],
	};
	site(options.site).configure?.(draft as never);
	const config = {
		url: "https://example.com",
		http: { security: {}, extensions: draft.http.extensions },
		siteUrl: options.siteUrl,
		localization: {
			locales: (options.site?.locales ?? ["en"]).map((code) => ({ code })),
			defaultLocale: "en",
		},
		translations: { locales: [] },
		collections: [],
		plugins: options.toolkit ? [{ key: "test", toolkit: options.toolkit }] : [],
		hooks: [],
	} as unknown as ResolvedLucidConfig;

	const app = new Hono<LucidHonoGeneric>();
	app.use(async (c, next) => {
		c.set("config", config);
		c.set("db", { adapter: {} } as never);
		const content = options.content?.();
		c.set("contentGeneration", content?.generation);
		c.set("contentChange", content?.change);
		c.set("kv", (options.kv ?? { key: "passthrough" }) as never);
		c.set("runtimeContext", {
			compiled: options.compiled ?? true,
			sharedCache: options.sharedCache,
			getConnectionInfo: () => ({ address: null }),
			pluginModules: {
				[PLUGIN_KEY]: {
					data: {
						kind: "build",
						buildId: "1",
						prefix: "site/",
						manifest: {},
						ui: null,
					},
					templates: Object.fromEntries(
						Object.entries(pages).map(([name, source]) => [
							name,
							async () => source,
						]),
					),
					components: {},
					renderers: {},
				},
			},
		} as never);
		await next();
	});
	for (const phase of phases) {
		for (const extension of draft.http.extensions) {
			if (extension.phase === phase) await extension.register(app, config);
		}
	}
	return app;
};

const read = async (path: string, pages = templates) => {
	const response = await (await createApp(pages)).request(path);
	return { status: response.status, body: await response.text() };
};

describe("registerSiteRoute", () => {
	test("serves the project's file pages before other plugins' routes", async () => {
		expect(await read("/sitemap.xml")).toEqual({
			status: 200,
			body: "<urlset>site</urlset>",
		});
		expect(await read("/sitemap-page.xml")).toEqual({
			status: 200,
			body: "Plugin /sitemap-page.xml",
		});
	});

	test("leaves file paths to later routes while the site fails to load, and the pages route reports it", async () => {
		const broken = {
			...templates,
			"pages/broken.kiln": "{% export revalidate = 60 %}Broken",
		};

		expect(await read("/robots.txt", broken)).toEqual({
			status: 200,
			body: "Plugin /robots.txt",
		});
		expect((await read("/contact", broken)).status).toBe(500);
	});

	test("serves HTML pages after other plugins' routes", async () => {
		expect(await read("/about")).toEqual({
			status: 200,
			body: "Plugin /about",
		});
		expect(await read("/contact")).toEqual({
			status: 200,
			body: "Site page",
		});
	});

	test("gives SSR pages their query string without Lucid's preview parameters, and ISR pages none", async () => {
		const pages = {
			...templates,
			"pages/search.kiln": `{{ query("q") ?? "none" }}|{{ query("preview") ?? "none" }}`,
			"pages/listing.kiln": `{% export mode = "isr" %}{{ query("q") ?? "none" }}`,
		};
		expect(await read("/search?q=kiln&preview=token", pages)).toEqual({
			status: 200,
			body: "kiln|none",
		});
		expect(await read("/listing?q=kiln", pages)).toEqual({
			status: 200,
			body: "none",
		});
	});

	test("keeps the query string on a template's redirect, unless the location has its own", async () => {
		const app = await createApp({
			...templates,
			"pages/old.kiln": `{{ redirect("/new") }}`,
			"pages/moved.kiln": `{{ redirect("/new?tab=2") }}`,
		});
		const location = async (path: string) =>
			(await app.request(path)).headers.get("location");

		expect(await location("/old?form=contact&status=sent")).toBe(
			"/new?form=contact&status=sent",
		);
		expect(await location("/moved?form=contact")).toBe("/new?tab=2");
	});

	test("revalidates a page even if the KV adapter keeps it for longer", async () => {
		const kv = createKv();
		const app = await createApp(
			{
				"pages/listing.kiln": `{% export mode = "isr" %}{% export revalidate = 10 %}Listing`,
			},
			{ kv },
		);
		vi.useFakeTimers();
		try {
			await app.request("/listing");
			vi.advanceTimersByTime(9999);
			await app.request("/listing");
			expect(kv.set).toHaveBeenCalledOnce();
			vi.advanceTimersByTime(1);
			await app.request("/listing");
			expect(kv.set).toHaveBeenCalledTimes(2);
		} finally {
			vi.useRealTimers();
		}
	});

	test("a plugin read invalidates its fragment and enclosing copies, including a copy made from a hit", async () => {
		let price = 0;
		let count = 0;
		const catalog = defineToolkit({
			key: "catalog",
			create: ({ context }) => ({
				price: async () => {
					await context.cache?.tag("catalog:prices");
					return ++price;
				},
			}),
		});
		const app = await createApp(
			{
				"pages/[id].kiln":
					'{% cache ["card", route.params.id] %}{% cache "price" %}{{ price() }}{% endcache %}{% endcache %}/{% cache "count" %}{{ count() }}{% endcache %}',
				"pages/update.kiln": "{{ update() }}",
			},
			{
				kv: createKv(),
				toolkit: catalog,
				site: {
					kiln: {
						functions: {
							price: defineSiteFunction(({ toolkit }) =>
								toolkit.catalog?.price(),
							),
							count: defineSiteFunction(async ({ render }) => {
								await render.state.context.cache?.tag("catalog:stock");
								return ++count;
							}),
							update: defineSiteFunction(async ({ render }) => {
								await invalidateCacheTags(render.state.context, [
									"catalog:prices",
								]);
								return "updated";
							}),
						},
					},
				},
			},
		);
		const read = async (path: string) => (await app.request(path)).text();
		expect(await read("/one")).toBe("1/1");
		expect(await read("/two")).toBe("1/1");
		expect(await read("/update")).toBe("updated");
		expect(await read("/two")).toBe("2/1");
		expect(await read("/one")).toBe("2/1");
	});

	test.each(["service", "site", "kiln"])(
		"doesn't save stale fragments when a %s tag changes during a read",
		async (source) => {
			const kv = createKv();
			const change = async (state: SiteState) => {
				await invalidateCacheTags(state.context, ["catalog:prices"]);
				return "£5";
			};
			const price =
				source === "site"
					? defineSiteFunction(async ({ render, tagCache }) => {
							await tagCache("catalog:prices");
							return change(render.state);
						})
					: withRender(async (render: RenderInfo<SiteState>) => {
							if (source === "kiln") render.tagCache("catalog:prices");
							else await render.state.context.cache?.tag("catalog:prices");
							return change(render.state);
						});
			const app = await createApp(
				{
					"pages/prices.kiln":
						'{% cache "outer" %}{% cache "price" %}{{ price() }}{% endcache %}{% endcache %}',
				},
				{ kv, site: { kiln: { functions: { price } } } },
			);
			expect(await (await app.request("/prices")).text()).toBe("£5");
			expect(kv.set).not.toHaveBeenCalled();
		},
	);

	test.each([
		{ mode: "ssr", source: "site" },
		{ mode: "isr", source: "site" },
		{ mode: "ssr", source: "kiln" },
		{ mode: "isr", source: "kiln" },
	] as const)(
		"serves the $mode result without caching it when a $source tag lookup fails",
		async ({ mode, source }) => {
			const kv = createKv();
			let lookupFinished = false;
			const price =
				source === "site"
					? defineSiteFunction(async ({ tagCache }) => {
							await tagCache("catalog:prices");
							expect(lookupFinished).toBe(true);
							return "£5";
						})
					: withRender((render: RenderInfo<SiteState>) => {
							render.tagCache("catalog:prices");
							return "£5";
						});
			const app = await createApp(
				{
					"pages/prices.kiln": '{% cache "price" %}{{ price() }}{% endcache %}',
				},
				{ kv, site: { mode, kiln: { functions: { price } } } },
			);
			kv.getMany.mockImplementation(async (_context, { keys }) => {
				if (keys.some(({ key }) => key.includes("catalog:prices"))) {
					await new Promise((resolve) => setTimeout(resolve, 0));
					lookupFinished = true;
					throw new Error("KV unavailable");
				}
				return [];
			});
			const response = await app.request("/prices");
			expect(await response.text()).toBe("£5");
			if (mode === "isr") {
				expect(response.headers.get("cache-control")).toBe("private, no-store");
			}
			expect(kv.set).not.toHaveBeenCalled();
		},
	);

	test("a rejected preview read keeps its fallback and enclosing sections private while a sibling stays cached", async () => {
		let attempts = 0;
		let menu = 0;
		const preview = defineSiteFunction(async ({ toolkit }) => {
			const result = await toolkit.documents.getSingle({
				collectionKey: "pages",
				version: "latest",
				preview: "",
			});
			return result.error?.status === 400 ? ++attempts : "unexpected";
		});
		const app = await createApp(
			{
				"pages/notice.kiln":
					'{% cache "outer" %}{% cache "notice" %}{{ preview() }}{% endcache %}/{% cache "menu" %}{{ menu() }}{% endcache %}{% endcache %}',
			},
			{
				kv: createKv(),
				site: { kiln: { functions: { preview, menu: () => ++menu } } },
			},
		);
		const read = async () => (await app.request("/notice")).text();
		expect(await read()).toBe("1/1");
		expect(await read()).toBe("2/1");
	});

	test("waits for a synchronous Kiln tag before storing the ISR page", async () => {
		const kv = createKv();
		const price = withRender((render: RenderInfo<SiteState>) => {
			render.tagCache("catalog:prices");
			return "£5";
		});
		const app = await createApp(
			{ "pages/prices.kiln": "{{ price() }}" },
			{ kv, site: { mode: "isr", kiln: { functions: { price } } } },
		);
		kv.getMany.mockImplementation(async (_context, { keys }) => {
			await new Promise((resolve) => setTimeout(resolve, 0));
			return keys.map(({ key }) => ({ key, value: "original" }));
		});
		expect(await (await app.request("/prices")).text()).toBe("£5");
		expect(kv.set.mock.calls[0]?.[1].value).toMatchObject({
			tokens: { "catalog:prices": "original" },
		});
	});

	test("collects custom page dependencies without reading KV on shared renders", async () => {
		const kv = createKv();
		const price = defineSiteFunction(async ({ render }) => {
			await render.state.context.cache?.tag("catalog:prices");
			return "£5";
		});
		const app = await createApp(
			{ "pages/prices.kiln": "{{ price() }}" },
			{
				kv,
				sharedCache,
				site: {
					mode: "isr",
					cacheControl: "public, s-maxage=60",
					kiln: { functions: { price } },
				},
			},
		);
		const response = await app.request("/prices");
		expect(await response.text()).toBe("£5");
		expect(response.headers.get("cache-tag")).toBe(
			`${STORE_CACHE_TAG},catalog:prices`,
		);
		expect(kv.getMany).not.toHaveBeenCalled();
	});

	test.each([
		{ shared: true, native: true },
		{ shared: false, native: true },
		{ shared: true, native: false },
		{ shared: false, native: false },
	])(
		"keeps ISR pages and island props private (shared $shared, native noStore $native)",
		async ({ shared, native }) => {
			const kv = createKv();
			const account = native
				? withRender((render: RenderInfo<SiteState>) => {
						render.noStore();
						return "Account";
					})
				: defineSiteFunction(({ noStore }) => {
						noStore();
						return "Account";
					});
			const app = await createApp(
				{
					"pages/account.kiln":
						'{% cache "account" %}{{ account() }}{% endcache %}{% island "islands/cart" %}Loading{% endisland %}',
					"islands/cart.kiln": "Cart",
				},
				{
					kv,
					sharedCache: shared ? sharedCache : undefined,
					site: {
						mode: "isr",
						cacheControl: "public, s-maxage=60",
						kiln: { functions: { account } },
					},
				},
			);
			const response = await app.request("/account");
			expect(await response.text()).toBe("AccountCart");
			expect(response.headers.get("cache-control")).toBe("private, no-store");
			expect(response.headers.has("cache-tag")).toBe(false);
			expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
			expect(kv.set).not.toHaveBeenCalled();
			expect(kv.setMany).not.toHaveBeenCalled();
		},
	);

	test("does not restore a public policy when a private render ends in a 404", async () => {
		const account = defineSiteFunction(({ render }) => {
			render.state.context.cache?.noStore();
			return "";
		});
		const app = await createApp(
			{
				"pages/account.kiln": "{{ account() }}{{ notFound() }}",
				"pages/_404.kiln": "Missing",
			},
			{
				kv: createKv(),
				sharedCache,
				site: {
					mode: "isr",
					cacheControl: "public, s-maxage=60",
					kiln: { functions: { account } },
				},
			},
		);
		const response = await app.request("/account");
		expect(response.status).toBe(404);
		expect(response.headers.get("cache-control")).toBe("private, no-store");
	});

	test("caches a public ISR page once, keeping deferred islands in KV and bounding the TTL", async () => {
		const kv = createKv();
		const app = await createApp(
			{
				"pages/listing.kiln": `{% export mode = "isr" %}{% export revalidate = 10 %}{% export cacheControl = "public, s-maxage=120" %}Listing{% island "islands/cart" %}Loading{% endisland %}`,
				"islands/cart.kiln": "Cart",
			},
			{ kv, sharedCache },
		);
		vi.useFakeTimers();
		try {
			const response = await app.request("/listing");
			expect(response.status).toBe(200);
			expect(await response.text()).toContain("Listing");
			expect(response.headers.get("cloudflare-cdn-cache-control")).toBe(
				"public, max-age=10",
			);
			expect(response.headers.get("cache-tag")).toBe(STORE_CACHE_TAG);
			expect(kv.get).not.toHaveBeenCalled();
			expect(kv.getMany).not.toHaveBeenCalled();
			expect(kv.set).not.toHaveBeenCalled();
			expect(kv.setMany).toHaveBeenCalledWith(
				expect.anything(),
				expect.objectContaining({
					items: [
						expect.objectContaining({
							key: expect.stringContaining(":island:"),
						}),
					],
					ttlSeconds: 10,
				}),
			);
		} finally {
			vi.useRealTimers();
		}
	});

	test("renders shared pages fresh when a request bypasses the runtime cache", async () => {
		const kv = createKv();
		let visible = true;
		const app = await createApp(
			{
				"pages/listing.kiln":
					'{% if visible() %}Listing{% island "islands/cart" %}Loading{% endisland %}{% else %}{{ notFound() }}{% endif %}',
				"islands/cart.kiln": "Cart",
				"pages/_404.kiln": "Missing",
			},
			{
				kv,
				sharedCache,
				site: {
					mode: "isr",
					cacheControl: "public, s-maxage=60",
					kiln: { functions: { visible: () => visible } },
				},
			},
		);
		const listing = await app.request("/listing?utm_source=one");
		expect(await listing.text()).toBe("ListingCart");
		expect(listing.headers.get("cache-control")).toBe("private, no-store");
		expect(listing.headers.has("cache-tag")).toBe(false);

		const retry = await app.request("/listing", {
			headers: { "Cache-Control": "max-age=0, No-Store" },
		});
		expect(await retry.text()).toBe("ListingCart");
		expect(retry.headers.get("cache-control")).toBe("private, no-store");
		expect(retry.headers.has("cache-tag")).toBe(false);

		visible = false;
		const responses = await Promise.all([
			app.request("/listing?gclid=two"),
			app.request("/listing", { headers: { authorization: "Bearer test" } }),
		]);
		for (const response of responses) {
			expect(response.status).toBe(404);
			expect(response.headers.get("cache-control")).toBe("private, no-store");
		}
		expect(kv.get).not.toHaveBeenCalled();
		expect(kv.set).not.toHaveBeenCalled();
		expect(kv.setMany).not.toHaveBeenCalled();
	});

	test("a content change retires stored pages and fragments without a KV purge, and a new generation their islands", async () => {
		const content = { generation: "first", change: "first:0" };
		let title = "Visible";
		const app = await createApp(
			{
				"pages/listing.kiln":
					'{% export mode = "isr" %}{{ title() }}{% island "islands/card" with { label: title() } %}Loading{% endisland %}',
				"islands/card.kiln": "{{ label }}",
				"pages/fragment.kiln":
					'{% cache "heading" %}{{ title() }}{% endcache %}',
			},
			{
				kv: createKv(),
				content: () => content,
				site: { kiln: { functions: { title: () => title } } },
			},
		);
		const body = async (path: string) => (await app.request(path)).text();

		const page = await body("/listing");
		const island = page.match(/<kiln-island src="([^"]+)"/)?.[1];
		if (!island) throw new Error("Expected a deferred island.");
		expect(await body(island)).toBe("Visible");
		expect(await body("/fragment")).toBe("Visible");

		title = "Replaced";
		expect(await body("/listing")).toBe(page);
		expect(await body("/fragment")).toBe("Visible");

		content.change = "first:1";
		expect(await body("/listing")).not.toBe(page);
		expect(await body("/fragment")).toBe("Replaced");
		expect(await body(island)).toBe("Visible");

		content.generation = "second";
		expect((await app.request(island)).status).toBe(404);
	});

	test("shares the path's KV page across tracking links on a KV-only site", async () => {
		const kv = createKv();
		const app = await createApp(
			{ "pages/listing.kiln": "Listing" },
			{
				kv,
				site: { mode: "isr", cacheControl: "public, s-maxage=60" },
			},
		);

		for (const query of ["utm_source=one", "gclid=two"]) {
			const response = await app.request(`/listing?${query}`);
			expect(await response.text()).toBe("Listing");
			expect(response.headers.has("cache-tag")).toBe(false);
		}
		expect(kv.set).toHaveBeenCalledOnce();
	});

	test("only opts a public ISR page into a shared cache on a compiled site", async () => {
		const pages = {
			"pages/listing.kiln": `{% export mode = "isr" %}Listing`,
			"pages/search.kiln": "Search",
			"pages/missing.kiln": `{% export mode = "isr" %}{{ notFound() }}`,
			"pages/private.kiln": `{% export mode = "isr" %}{% export cacheControl = "private, no-store" %}Private`,
		};
		const options = {
			kv: createKv(),
			site: { cacheControl: "public, s-maxage=60" },
			sharedCache,
		};
		const app = await createApp(pages, options);
		const shared = async (path: string, headers?: Record<string, string>) =>
			(await app.request(path, { headers })).headers.get(
				"cloudflare-cdn-cache-control",
			);
		expect(await shared("/listing")).toBe("public, max-age=60");
		expect(await shared("/search")).toBeNull();
		expect(await shared("/missing")).toBeNull();
		expect(await shared("/private")).toBeNull();
		expect(
			await shared("/listing", { authorization: "Bearer test" }),
		).toBeNull();
		expect(await shared("/listing", { cookie: "name=test" })).toBe(
			"public, max-age=60",
		);

		const dev = await createApp(pages, { ...options, compiled: false });
		expect(
			(await dev.request("/listing")).headers.has(
				"cloudflare-cdn-cache-control",
			),
		).toBe(false);
	});

	test("allows path locales and skips locales based on a domain, a header or a cookie", async () => {
		const cached = async (
			locale?: SitePluginOptions["locale"],
			siteUrl?: ResolvedLucidConfig["siteUrl"],
		) => {
			const app = await createApp(
				{ "pages/[...slug].kiln": "{{ locale }}" },
				{
					site: {
						mode: "isr",
						locales: ["en", "fr"],
						locale,
						cacheControl: "public, s-maxage=30",
					},
					kv: createKv(),
					sharedCache,
					siteUrl,
				},
			);
			const response = await app.request("/fr/accueil");
			expect(response.status).toBe(200);
			return response.headers.has("cache-tag");
		};
		expect(
			await cached(({ path }) => (path.startsWith("/fr") ? "fr" : "en")),
		).toBe(true);
		expect(await cached(({ cookie }) => cookie("locale") ?? "en")).toBe(false);
		expect(await cached(({ header }) => header("X-Locale") ?? "en")).toBe(
			false,
		);
		expect(
			await cached(({ url }) => (url?.host === "example.fr" ? "fr" : "en")),
		).toBe(false);
		expect(await cached(undefined, { en: "/", fr: "https://example.fr" })).toBe(
			false,
		);
	});

	test("renders a preview of an ISR page for its request, without storing it or letting caches keep it", async () => {
		const kv = createKv();
		const app = await createApp(
			{
				...templates,
				"pages/listing.kiln": `{% export mode = "isr" %}{{ isPreview() ? "Preview" : "Published" }}`,
			},
			{ site: { cacheControl: "public, s-maxage=60" }, kv, sharedCache },
		);

		const published = await app.request("/listing");
		expect(await published.text()).toBe("Published");
		expect(published.headers.get("cache-control")).toBe("public, s-maxage=60");
		expect(published.headers.get("cache-tag")).toBe(STORE_CACHE_TAG);
		vi.clearAllMocks();

		readPreview.mockImplementationOnce(async ({ hono }) => {
			hono.header("Cache-Control", "private, no-store");
			hono.header("X-Robots-Tag", "noindex, nofollow");
			return {
				preview: {
					kind: "preview",
					token: "a".repeat(43),
					mode: "navigable",
					expiresAt: "2099-01-01T00:00:00.000Z",
					entry: {
						collectionKey: "page",
						documentId: 1,
						version: "latest",
						versionId: null,
					},
					builder: false,
				},
			};
		});
		const preview = await app.request(`/listing?preview=${"a".repeat(43)}`);
		expect(preview.status).toBe(200);
		expect(preview.headers.has("cache-tag")).toBe(false);
		expect(await preview.text()).toMatch(/^Preview/);
		expect(preview.headers.get("cache-control")).toBe("private, no-store");
		expect(preview.headers.get("x-robots-tag")).toBe("noindex, nofollow");
		expect(kv.get).not.toHaveBeenCalled();
		expect(kv.getMany).not.toHaveBeenCalled();
		expect(kv.set).not.toHaveBeenCalled();
	});

	test("answers a preview link that has expired or isn't valid with a 401 page that caches and search engines skip", async () => {
		const actual = await vi.importActual<{ default: ReadPreview }>(
			"../preview/read-preview.js",
		);
		readPreview.mockImplementationOnce(actual.default);

		const response = await (
			await createApp()
		).request("/contact?tab=2&preview=not-a-token");
		expect(response.status).toBe(401);
		expect(response.headers.get("cache-control")).toBe("private, no-store");
		expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
		expect(response.headers.get("referrer-policy")).toBe("no-referrer");
		expect(await response.text()).toContain(
			'<a href="/contact?tab=2">View the published page</a>',
		);
	});
});
