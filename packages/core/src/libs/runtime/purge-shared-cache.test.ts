import { afterAll, beforeAll, expect, test, vi } from "vitest";
import purgeSharedMediaCache from "../../services/media/helpers/purge-shared-media-cache.js";
import createServiceContext from "../../utils/services/create-service-context.js";
import {
	startTransaction,
	transactional,
} from "../../utils/services/transactions/index.js";
import type { ServiceContext } from "../../utils/services/types.js";
import getTestConfig from "../../utils/test-helpers/get-test-config.js";
import { applyRuntimeCache } from "../http/utils/apply-shared-cache.js";
import { copy, createTranslationStore } from "../i18n/index.js";
import clearKv from "../kv/clear.js";
import { invalidateHttpCacheTags } from "../kv/http-cache.js";
import logger from "../logger/index.js";
import purgeSharedCache from "./purge-shared-cache.js";
import type { AdapterRuntimeContext, SharedCache } from "./types.js";

const fixture = getTestConfig();
const purge = vi.fn<SharedCache["purge"]>();
let context: ServiceContext;

beforeAll(async () => {
	const runtimeContext: AdapterRuntimeContext = {
		runtime: "test",
		host: "lucid",
		compiled: false,
		getConnectionInfo: () => ({}),
		buildModule: null,
		sharedCache: { headers: () => ({}), purge },
	};
	context = createServiceContext({
		config: await fixture.getConfig(),
		database: await fixture.getDatabase(),
		translationStore: createTranslationStore({
			defaultLocale: "en",
			bundles: {},
		}),
		runtimeContext,
	});
});
afterAll(() => fixture.destroy());

test("purges a transaction's tags together once it commits, and none when it rolls back", async () => {
	await transactional(async (transaction) => {
		await purgeSharedCache(transaction, ["content-media"]);
		await purgeSharedCache(transaction, ["content-media", "pages"]);
		expect(purge).not.toHaveBeenCalled();
		return { error: undefined, data: undefined };
	})(context);
	await transactional(async (transaction) => {
		await purgeSharedCache(transaction, ["rolled-back"]);
		return {
			error: {
				status: 400,
				message: copy("server:core.errors.default.message"),
			},
			data: undefined,
		};
	})(context);

	expect(purge).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
		tags: ["content-media", "pages"],
	});
});

test("logs a purge the cache refuses without failing the change", async () => {
	purge.mockRejectedValueOnce(new Error("Rate limited"));
	const logged = vi.spyOn(logger, "error").mockImplementation(() => {});

	await expect(
		purgeSharedCache(context, ["content-media"]),
	).resolves.toBeUndefined();
	expect(logged).toHaveBeenCalledWith(
		expect.objectContaining({ data: { tags: ["content-media"] } }),
	);
});

test("purges the broader tag instead once a transaction passes the limit, or purges it itself", async () => {
	purge.mockClear();
	await transactional(async (transaction) => {
		for (const id of [1, 2, 3]) {
			await purgeSharedCache(transaction, [`media-${id}`], {
				coveredBy: { tag: "media", limit: 2 },
			});
		}
		return { error: undefined, data: undefined };
	})(context);
	await transactional(async (transaction) => {
		await purgeSharedCache(transaction, ["media-1"], {
			coveredBy: { tag: "media", limit: 2 },
		});
		await purgeSharedCache(transaction, ["media"]);
		return { error: undefined, data: undefined };
	})(context);

	expect(purge.mock.calls.map(([, params]) => params.tags)).toEqual([
		["media"],
		["media"],
	]);
});

test("a failed savepoint contributes no tags to a later purge", async () => {
	purge.mockClear();
	await using parent = await startTransaction(context);
	{
		await using discarded = await startTransaction(parent.context);
		await purgeSharedCache(discarded.context, ["discarded"]);
	}
	await using kept = await startTransaction(parent.context);
	await purgeSharedCache(kept.context, ["kept"]);
	await kept.commit();
	await purgeSharedCache(parent.context, ["parent"]);
	expect(purge).not.toHaveBeenCalled();
	await parent.commit();
	expect(purge).toHaveBeenCalledExactlyOnceWith(context, {
		tags: ["kept", "parent"],
	});
});

test("an extension needs a registered cache tag before it can cache a response", () => {
	const warning = vi.spyOn(logger, "warn").mockImplementation(() => {});
	const header = vi.fn();
	try {
		applyRuntimeCache({ header, set: vi.fn() } as never, context, {
			ttlSeconds: 60,
			tags: ["unregistered"],
		});
		expect(header).not.toHaveBeenCalled();
		expect(warning).toHaveBeenCalledWith(
			expect.objectContaining({
				message: expect.stringContaining("cacheTag"),
			}),
		);
	} finally {
		warning.mockRestore();
	}
});

test("purges pages with media after commit, leaving content tags out of the media CDN", async () => {
	purge.mockClear();
	const cdnPurge = vi.fn<SharedCache["purge"]>();
	const site: ServiceContext = {
		...context,
		cdn: {
			type: "cdn-adapter",
			key: "media",
			url: "https://cdn.example.com",
			cache: { headers: () => ({}), purge: cdnPurge },
		},
		config: {
			...context.config,
			http: {
				...context.config.http,
				extensions: [
					{
						key: "pages",
						phase: "fallback",
						cacheTag: "pages",
						register: vi.fn(),
					},
				],
			},
		},
	};
	await invalidateHttpCacheTags(context, ["no-pages"]);
	await using parent = await startTransaction(site);
	{
		await using discarded = await startTransaction(parent.context);
		await invalidateHttpCacheTags(discarded.context, ["rolled-back"]);
	}
	await invalidateHttpCacheTags(parent.context, ["posts", "authors"]);
	await purgeSharedCache(parent.context, ["media-7"]);
	await invalidateHttpCacheTags(parent.context, ["authors"]);
	expect(purge).not.toHaveBeenCalled();
	await parent.commit();

	expect(purge).toHaveBeenCalledExactlyOnceWith(site, {
		tags: ["posts", "authors", "media-7"],
	});
	expect(cdnPurge).toHaveBeenCalledExactlyOnceWith(site, { tags: ["media-7"] });
	await clearKv(site);
	expect(purge).toHaveBeenLastCalledWith(site, { tags: ["pages"] });
	expect(cdnPurge).toHaveBeenCalledOnce();
});

test("a framework host can invalidate cached pages without an HTTP extension", async () => {
	purge.mockClear();
	const hosted: ServiceContext = {
		...context,
		runtimeContext: {
			...context.runtimeContext!,
			host: "astro",
			hostPageCache: true,
		},
	};
	await using tx = await startTransaction(hosted);
	await invalidateHttpCacheTags(tx.context, [
		"content-documents:blog:production",
	]);
	expect(purge).not.toHaveBeenCalled();
	await tx.commit();
	expect(purge).toHaveBeenCalledExactlyOnceWith(hosted, {
		tags: ["content-documents:blog:production"],
	});
	await clearKv(hosted);
	expect(purge).toHaveBeenLastCalledWith(hosted, { tags: ["astro"] });
});

test("names the changed content for the host, and marks all of it when clearing KV fails", async () => {
	const markContentChanged = vi.fn(async () => {});
	const { adapter } = context.db;
	adapter.markContentChanged = markContentChanged;
	const clear = vi
		.spyOn(context.kv, "clear")
		.mockRejectedValueOnce(new Error("KV is unavailable"));
	try {
		await using tx = await startTransaction(context);
		await invalidateHttpCacheTags(tx.context, ["posts"]);
		expect(markContentChanged).toHaveBeenCalledExactlyOnceWith(
			tx.context.db.kysely,
			["posts"],
		);
		await purgeSharedMediaCache(tx.context, []);
		expect(markContentChanged).toHaveBeenCalledOnce();
		await purgeSharedMediaCache(tx.context, [7]);
		expect(markContentChanged).toHaveBeenLastCalledWith(tx.context.db.kysely, [
			"media-7",
		]);
		await tx.commit();

		await expect(clearKv(context)).rejects.toThrow("KV is unavailable");
		expect(markContentChanged).toHaveBeenLastCalledWith(context.db.kysely);
		expect(markContentChanged).toHaveBeenCalledTimes(3);
	} finally {
		delete adapter.markContentChanged;
		clear.mockRestore();
	}
});
