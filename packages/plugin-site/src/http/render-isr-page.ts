import { applyRuntimeCache } from "@lucidcms/core/extension";
import type { LucidHonoContext } from "@lucidcms/core/types";
import type { MatchedRoute } from "rou3";
import coalesceRenders from "../cache/coalesce-renders.js";
import readStoredPage from "../cache/read-stored-page.js";
import renderStoredPage, {
	type RenderedPage,
} from "../cache/render-stored-page.js";
import sharedPageLifetime from "../cache/shared-page-lifetime.js";
import { storeKeys } from "../constants.js";
import getRouteParams from "../router/get-route-params.js";
import type { Site } from "../site/create-site-loader.js";
import type { SitePage, SiteState } from "../types.js";

/** A shared cache miss always renders fresh content so a stale KV replica can't refill a purged page. */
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
	const sharedSeconds =
		context.runtimeContext?.sharedCache &&
		props.allowSharedCache &&
		!hono.req.raw.headers.has("Authorization") &&
		!hono.req.raw.headers.has("Cookie")
			? sharedPageLifetime(cacheControl)
			: undefined;
	const key = storeKeys.page(site.cacheNamespace, state.locale, state.path);
	let stored: RenderedPage | null = sharedSeconds
		? null
		: await readStoredPage(context, key);
	if (!stored) {
		const rendering = coalesceRenders(
			sharedSeconds ? `shared:${key}` : key,
			(signal, stopSharing) =>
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
					key: sharedSeconds ? undefined : key,
				}),
		);
		hono.get("ctx")?.waitUntil(rendering.catch(() => {}));
		stored = await rendering;
	}

	if ("noStore" in stored) {
		return hono.body(stored.body, 200, {
			"content-type": stored.contentType,
			"cache-control": "private, no-store",
		});
	}
	if (sharedSeconds && stored.shared) {
		const remaining = Math.floor((stored.expiresAt - Date.now()) / 1000);
		if (remaining > 0) {
			applyRuntimeCache(hono, context, {
				ttlSeconds: Math.min(sharedSeconds, remaining),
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
