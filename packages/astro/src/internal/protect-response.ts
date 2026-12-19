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
		url.searchParams.has("preview") || getPageReads(locals)?.noStore;
	const sensitive =
		noStore ||
		response.headers.has("Set-Cookie") ||
		!cookies.headers().next().done ||
		["Cache-Control", "CDN-Cache-Control", "Cloudflare-CDN-Cache-Control"].some(
			(name) =>
				/\b(?:private|no-store)\b/i.test(response.headers.get(name) ?? ""),
		);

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
	if (
		!noStore &&
		!response.headers.has("Cache-Tag") &&
		!response.headers.has("CDN-Cache-Control") &&
		!response.headers.has("Cloudflare-CDN-Cache-Control")
	) {
		return response;
	}
	const headers = new Headers(response.headers);
	if (noStore) headers.set("Cache-Control", "private, no-store");
	headers.delete("Cache-Tag");
	for (const name of ["CDN-Cache-Control", "Cloudflare-CDN-Cache-Control"]) {
		if (headers.has(name)) headers.set(name, "no-store");
	}
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
};

export default protectResponse;
