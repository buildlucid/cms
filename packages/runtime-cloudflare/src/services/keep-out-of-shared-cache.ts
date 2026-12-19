import { exceedsCacheTagLimits } from "./cache-tags.js";
import {
	getSharedCacheMark,
	SHARED_CACHE_MARK_HEADER,
} from "./shared-cache-mark.js";

const CDN_CACHE_CONTROL = "Cloudflare-CDN-Cache-Control";

const forbidsSharing = (headers: Headers) =>
	headers.has("Set-Cookie") ||
	["Cache-Control", "CDN-Cache-Control"].some((name) =>
		/\b(?:private|no-store)\b/i.test(headers.get(name) ?? ""),
	);

/**
 * Removes the internal cache mark from GET and HEAD responses. Sends no-store to Workers Cache
 * unless Lucid marked its response or the host explicitly opted its own route in.
 */
const keepOutOfSharedCache = (
	request: Request,
	response: Response,
	source: "lucid" | "host" | "disabled" = "lucid",
): Response => {
	if (request.method !== "GET" && request.method !== "HEAD") return response;
	if (response.status === 101) return response;

	const approved =
		source === "host"
			? response.headers.has(CDN_CACHE_CONTROL)
			: source === "lucid" &&
				response.headers.get(SHARED_CACHE_MARK_HEADER) === getSharedCacheMark();
	const tags = source === "host" && response.headers.get("Cache-Tag");
	const overflow = tags && exceedsCacheTagLimits(tags);
	const shareable =
		approved &&
		!overflow &&
		!forbidsSharing(response.headers) &&
		!new URL(request.url).searchParams.has("preview");
	const update = (headers: Headers) => {
		headers.delete(SHARED_CACHE_MARK_HEADER);
		if (overflow || source === "disabled") headers.delete("Cache-Tag");
		if (!shareable) headers.set(CDN_CACHE_CONTROL, "no-store");
	};

	try {
		update(response.headers);
		return response;
	} catch {
		// oxlint-disable-next-line lucid/comments -- setting headers on it would throw
		// A response from `fetch` or `Response.redirect` has immutable headers.
		const copy = new Response(response.body, response);
		update(copy.headers);
		return copy;
	}
};

export default keepOutOfSharedCache;
