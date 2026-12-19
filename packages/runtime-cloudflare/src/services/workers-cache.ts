import { LucidError, logger } from "@lucidcms/core/runtime";
import type { SharedCache } from "@lucidcms/core/types";
// oxlint-disable-next-line lucid/comments -- workerd builds without Workers Cache don't export cache
// A namespace import, as workerd builds without Workers Cache don't export `cache`.
import * as workers from "cloudflare:workers";
import {
	getSharedCacheMark,
	SHARED_CACHE_MARK_HEADER,
} from "./shared-cache-mark.js";

const REPEAT_PURGE_MS = 10_000;

/** Keeps Lucid's tags apart from any the Worker's own responses use. Cloudflare compares tags case-insensitively. */
const toCacheTag = (tag: string) => `lucid:${tag}`;

const purgeTags = async (tags: string[]) => {
	if (!workers.cache) return;

	const result = await workers.cache.purge({ tags: tags.map(toCacheTag) });
	if (!result.success) {
		throw new LucidError({
			message: `Workers Cache didn't purge: ${result.errors.map((error) => error.message).join("; ")}`,
		});
	}
};

/**
 * Uses Workers Cache to serve hits without running Lucid. Cloudflare strips CDN policy headers
 * before delivery.
 */
const workersCache: SharedCache = {
	headers: (_context, policy) => ({
		"Cloudflare-CDN-Cache-Control": `public, max-age=${policy.ttlSeconds}`,
		"Cache-Tag": policy.tags.map(toCacheTag).join(","),
		[SHARED_CACHE_MARK_HEADER]: getSharedCacheMark(),
	}),
	purge: async (_context, { tags }) => {
		// oxlint-disable-next-line lucid/comments -- must be queued before the first purge, which may be refused
		// queued before the first purge, so it still runs when that one is refused
		workers.waitUntil?.(
			new Promise((resolve) => setTimeout(resolve, REPEAT_PURGE_MS))
				.then(() => purgeTags(tags))
				.catch((error: unknown) => {
					logger.error({
						message: "Workers Cache didn't repeat a purge",
						data: { tags },
						error,
					});
				}),
		);
		await purgeTags(tags);
	},
};

export default workersCache;
