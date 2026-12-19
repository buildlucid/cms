import type { HostedLucid } from "@lucidcms/core/types";
import type { APIContext } from "astro";
import bufferPage from "./buffer-page.js";
import protectResponse, {
	type CacheContext,
	stripCacheHeaders,
} from "./protect-response.js";
import { getPageReads } from "./request-invocation.js";

const MAX_RENDER_MS = 500;

/** Adds dependencies before Astro emits cache headers. A partial render cannot safely populate the cache. */
const cachePage = async (
	context: CacheContext & {
		cache: Pick<APIContext["cache"], "options">;
		request: Request;
	},
	response: Response,
	pageCache: NonNullable<HostedLucid["pageCache"]>,
	started: number,
) => {
	const { cache, request } = context;
	const uncached = (page: Response) => {
		pageCache.disable();
		cache.set(false);
		return stripCacheHeaders(page, getPageReads(context.locals)?.noStore);
	};

	const remaining = MAX_RENDER_MS - (Date.now() - started);
	if (
		(cache.options.maxAge ?? 0) <= 0 ||
		request.method !== "GET" ||
		response.status !== 200 ||
		!response.body ||
		response.headers.has("Content-Encoding") ||
		remaining <= 0 ||
		getPageReads(context.locals)?.noStore
	) {
		return uncached(response);
	}

	const buffered = await bufferPage(response.body, request.signal, remaining);
	const page = protectResponse(context, new Response(buffered.body, response));
	const reads = getPageReads(context.locals);
	if (
		!buffered.complete ||
		Date.now() - started >= MAX_RENDER_MS ||
		(cache.options.maxAge ?? 0) <= 0 ||
		reads?.noStore
	) {
		return uncached(page);
	}

	if (reads?.tags.size) {
		const tags = pageCache.tags([...reads.tags]);
		if (!tags) return uncached(page);
		cache.set({ tags });
	}
	return page;
};

export default cachePage;
