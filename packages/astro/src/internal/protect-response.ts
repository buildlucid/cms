import type { APIContext } from "astro";
import constants from "../constants.js";

type CacheContext = {
	url: URL;
	cache: Pick<APIContext["cache"], "enabled" | "set">;
	cookies: Pick<APIContext["cookies"], "headers">;
};

/** Let Lucid control its routes and keep Astro route rules from making private responses public. */
const protectResponse = (
	{ url, cache, cookies }: CacheContext,
	response: Response,
) => {
	const preview = url.searchParams.has("preview");
	const sensitive =
		preview ||
		response.headers.has("Set-Cookie") ||
		!cookies.headers().next().done ||
		/\b(?:private|no-store)\b/i.test(
			response.headers.get("Cache-Control") ?? "",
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

	if (!sensitive || response.status === 101) return response;
	if (
		!preview &&
		!response.headers.has("Cache-Tag") &&
		!response.headers.has("CDN-Cache-Control") &&
		!response.headers.has("Cloudflare-CDN-Cache-Control")
	) {
		return response;
	}
	const headers = new Headers(response.headers);
	if (preview) headers.set("Cache-Control", "private, no-store");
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
