import { isPrivateResponse, previewParams } from "@lucidcms/core/runtime";
import type { APIContext } from "astro";
import constants from "../constants.js";
import { getPageReads } from "./request-invocation.js";

export type CacheContext = {
	url: URL;
	locals: object;
	cache: Pick<APIContext["cache"], "enabled" | "set">;
	cookies: Pick<APIContext["cookies"], "headers">;
};

/** Let Lucid control its routes and keep Astro route rules from making private responses public. */
const protectResponse = (
	{ url, cache, cookies, locals }: CacheContext,
	response: Response,
) => {
	const noStore =
		url.searchParams.has(previewParams.token) || getPageReads(locals)?.noStore;
	const sensitive =
		noStore ||
		!cookies.headers().next().done ||
		isPrivateResponse(response.headers);

	if (
		cache.enabled &&
		(sensitive ||
			constants.mountPaths.some(
				(path) => url.pathname === path || url.pathname.startsWith(`${path}/`),
			))
	) {
		cache.set(false);
	}

	return sensitive ? stripCacheHeaders(response, noStore) : response;
};

/** Removes any explicit CDN policy that could still allow storage after Astro opts out. */
export const stripCacheHeaders = (response: Response, noStore = false) => {
	if (response.status === 101) return response;

	const cdnPolicies = [...response.headers.keys()].filter((name) =>
		name.endsWith("-cache-control"),
	);
	if (
		!noStore &&
		!response.headers.has("Cache-Tag") &&
		cdnPolicies.length === 0
	) {
		return response;
	}

	const headers = new Headers(response.headers);
	if (noStore) headers.set("Cache-Control", "private, no-store");
	headers.delete("Cache-Tag");
	for (const name of cdnPolicies) headers.set(name, "no-store");
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
};

export default protectResponse;
