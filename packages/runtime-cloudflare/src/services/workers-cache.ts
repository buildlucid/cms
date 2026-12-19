import { LucidError, logger } from "@lucidcms/core/runtime";
import type { SharedCache } from "@lucidcms/core/types";
// oxlint-disable-next-line lucid/comments -- a named import fails on some workerd builds
// A namespace import, as workerd builds without Workers Cache don't export `cache`.
import * as workers from "cloudflare:workers";
import { CACHE_BINDING } from "../constants.js";
import isRecord from "../utils/is-record.js";
import {
	ALL_LUCID_TAG,
	getCacheTags,
	toCacheTag,
	validTag,
} from "./cache-tags.js";
import {
	getSharedCacheMark,
	SHARED_CACHE_MARK_HEADER,
} from "./shared-cache-mark.js";

const REPEAT_PURGE_MS = 10_000;
// https://developers.cloudflare.com/cache/how-to/purge-cache/#availability-and-limits
const MAX_PURGE_TAGS = 100;

const purgeTags = async (tags: string[]) => {
	if (!workers.cache?.purge) return;

	const result = await workers.cache.purge({ tags });
	if (!result.success) {
		throw new LucidError({
			message: `Workers Cache didn't purge: ${result.errors.map((error) => error.message).join("; ")}`,
		});
	}
};

/**
 * Private RPC on the default entrypoint, which owns the cache even when an alarm or
 * a task service made the change. Large batches purge all Lucid responses in one call.
 */
export const lucidPurgeCache = async (tags: string[]) => {
	const purged =
		tags.length > MAX_PURGE_TAGS
			? [ALL_LUCID_TAG]
			: tags.map(toCacheTag).filter(validTag);
	if (purged.length === 0) return;

	// oxlint-disable-next-line lucid/comments -- the first purge may be refused
	// Queued before the first purge, so it still runs when that one is refused.
	workers.waitUntil?.(
		new Promise((resolve) => setTimeout(resolve, REPEAT_PURGE_MS))
			.then(() => purgeTags(purged))
			.catch((error: unknown) => {
				logger.error({
					message: "Workers Cache didn't repeat a purge",
					data: { tags: purged },
					error,
				});
			}),
	);
	await purgeTags(purged);
};

const isCacheService = (
	value: unknown,
): value is typeof workers.exports.default =>
	isRecord(value) && typeof value.lucidPurgeCache === "function";

/** Local writes under `--remote` purge the deployment, without caching dev responses. */
export const remoteWorkersCache: SharedCache = {
	headers: () => ({}),
	purge: async (context, { tags }) => {
		const service = context.env?.[CACHE_BINDING];
		if (!isCacheService(service)) {
			throw new LucidError({
				message: `Missing cache service binding "${CACHE_BINDING}".`,
			});
		}
		await service.lucidPurgeCache(tags);
	},
};

/** Local previews may expose the cache without a purge API. Keep serving ISR pages from KV there. */
export const supportsWorkersCache = () =>
	typeof workers.cache?.purge === "function";

/**
 * Uses Workers Cache to serve hits without running Lucid. Cloudflare strips CDN policy headers
 * before delivery.
 */
const workersCache: SharedCache = {
	headers: (_context, policy): Record<string, string> => {
		const tags = getCacheTags(policy.tags);
		if (
			(policy.renderStartedAt !== undefined &&
				Date.now() - policy.renderStartedAt >= REPEAT_PURGE_MS) ||
			!tags
		) {
			return { "Cloudflare-CDN-Cache-Control": "no-store" };
		}

		return {
			"Cloudflare-CDN-Cache-Control": `public, max-age=${policy.ttlSeconds}`,
			"Cache-Tag": tags.join(","),
			[SHARED_CACHE_MARK_HEADER]: getSharedCacheMark(),
		};
	},
	purge: async (_context, { tags }) => {
		await workers.exports.default.lucidPurgeCache(tags);
	},
};

export default workersCache;
