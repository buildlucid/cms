import { applyRuntimeCache } from "@lucidcms/core/extension";
import type { LucidHonoContext } from "@lucidcms/core/types";
import type { MatchedRoute } from "rou3";
import coalesceRenders from "../cache/coalesce-renders.js";
import readStoredPage from "../cache/read-stored-page.js";
import renderStoredPage, {
	type RenderedPage,
} from "../cache/render-stored-page.js";
import renderWithTimeout, {
	type StoredPageRender,
} from "../cache/render-with-timeout.js";
import sharedPageLifetime from "../cache/shared-page-lifetime.js";
import { storeKeys } from "../constants.js";
import getRouteParams from "../router/get-route-params.js";
import type { Site } from "../site/create-site-loader.js";
import type { PageStore, SitePage, SiteState } from "../types.js";

/** Pages the runtime keeps render for every request that reaches Lucid. Pages in KV are read from there, and requests share a render. */
const renderIsrPage = async (props: {
	hono: LucidHonoContext;
	site: Site;
	match: MatchedRoute<SitePage>;
	state: SiteState;
	cacheControl: string | undefined;
	allowSharedCache: boolean;
	onNoStore: () => void;
}) => {
	const { hono, site, match, state, cacheControl } = props;
	const { context } = state;
	const sharedSeconds = context.runtimeContext?.sharedCache
		? sharedPageLifetime(cacheControl)
		: undefined;
	const store: PageStore =
		sharedSeconds === undefined
			? {
					type: "kv",
					key: storeKeys.page(
						site.cacheNamespace,
						state.locale,
						state.path,
						context.contentChange,
					),
				}
			: {
					type: "runtime",
					seconds: sharedSeconds,
					bypass:
						!props.allowSharedCache ||
						hono.req.raw.headers.has("Authorization") ||
						/(?:^|,)\s*no-store\s*(?:,|$)/i.test(
							hono.req.header("Cache-Control") ?? "",
						),
				};

	let stored: RenderedPage | null =
		store.type === "kv" ? await readStoredPage(context, store.key) : null;
	if (!stored) {
		const render: StoredPageRender = (signal, stopSharing) =>
			renderStoredPage({
				onNoStore: () => {
					stopSharing();
					props.onNoStore();
				},
				site,
				page: match.data,
				params: getRouteParams(match),
				state,
				signal,
				store,
			});
		const rendering =
			store.type === "kv"
				? coalesceRenders(store.key, render)
				: renderWithTimeout(render);
		hono.get("ctx")?.waitUntil(rendering.catch(() => {}));
		stored = await rendering;
	}

	if ("noStore" in stored) {
		return hono.body(stored.body, 200, {
			"content-type": stored.contentType,
			"cache-control": "private, no-store",
		});
	}
	if (store.type === "runtime" && stored.shared) {
		const remaining = Math.floor((stored.expiresAt - Date.now()) / 1000);
		if (remaining > 0) {
			applyRuntimeCache(hono, context, {
				ttlSeconds: Math.min(store.seconds, remaining),
				...stored.shared,
			});
		}
	}
	return hono.body(stored.body, 200, {
		"content-type": stored.contentType,
		...(cacheControl ? { "cache-control": cacheControl } : {}),
	});
};

export default renderIsrPage;
