import type {
	HttpExtension,
	HttpExtensionPhase,
	LucidHonoGeneric,
	ResolvedLucidConfig,
} from "@lucidcms/core/types";
import { Hono } from "hono";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { PLUGIN_KEY } from "../constants.js";
import site from "../plugin.js";
import type { SitePluginOptions } from "../types.js";

type ReadPreview = typeof import("../preview/read-preview.js").default;

const readPreview = vi.hoisted(() => vi.fn<ReadPreview>());
vi.mock("../preview/read-preview.js", () => ({ default: readPreview }));

beforeEach(() => {
	readPreview.mockReset();
	readPreview.mockResolvedValue({ preview: null });
});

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

/** Another plugin's root routes, registered where the SEO plugin registers its sitemap files. */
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

/** A KV store kept in memory, which records what the site reads and stores. */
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
		// Cache tag tokens, which no page here reads.
		getMany: vi.fn(
			async (_context: unknown, params: { keys: Array<{ key: string }> }) =>
				params.keys.map(({ key }) => ({ key, value: null })),
		),
	};
};

/** An app with the site plugin's routes and another plugin's, registered phase by phase as Lucid does. */
const createApp = async (
	pages = templates,
	options: {
		site?: SitePluginOptions;
		kv?: ReturnType<typeof createKv>;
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
		http: { security: {} },
		localization: { locales: [{ code: "en" }], defaultLocale: "en" },
		translations: { locales: [] },
		collections: [],
		plugins: [],
		hooks: [],
	} as unknown as ResolvedLucidConfig;

	const app = new Hono<LucidHonoGeneric>();
	app.use(async (c, next) => {
		c.set("config", config);
		// Without a store, ISR pages render for each request, as without a KV plugin.
		c.set("kv", (options.kv ?? { key: "passthrough" }) as never);
		c.set("runtimeContext", {
			compiled: true,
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
		// `revalidate` only fits ISR pages, so this site fails to load.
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

	test("renders a preview of an ISR page for its request, without storing it or letting caches keep it", async () => {
		const kv = createKv();
		const app = await createApp(
			{
				...templates,
				"pages/listing.kiln": `{% export mode = "isr" %}{{ isPreview() ? "Preview" : "Published" }}`,
			},
			{ site: { cacheControl: "public, s-maxage=60" }, kv },
		);

		const published = await app.request("/listing");
		expect(await published.text()).toBe("Published");
		expect(published.headers.get("cache-control")).toBe("public, s-maxage=60");
		expect(kv.set).toHaveBeenCalledOnce();
		vi.clearAllMocks();

		readPreview.mockImplementationOnce(async ({ hono }) => {
			// The headers the toolkit sets on every preview.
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
