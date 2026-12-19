import { copy, LucidError, logger } from "@lucidcms/core";
import type { CdnAdapterInstance } from "@lucidcms/core/types";
import {
	ADAPTER_KEY,
	API_URL,
	MAX_TAG_PURGES,
	PLUGIN_KEY,
	REPEAT_PURGE_MS,
} from "./constants.js";
import type { PluginOptions } from "./types.js";

/** Keeps Lucid's tags apart from any others the pull zone's origin sends. */
const toCacheTag = (tag: string) => `lucid-${tag}`;

const purgeRequest = async (options: PluginOptions, tag?: string) => {
	const response = await fetch(
		`${API_URL}/pullzone/${encodeURIComponent(String(options.pullZoneId))}/purgeCache`,
		{
			method: "POST",
			headers: {
				AccessKey: options.apiKey,
				"content-type": "application/json",
			},
			body: JSON.stringify(tag ? { CacheTag: `* ${toCacheTag(tag)} *` } : {}),
		},
	);
	if (!response.ok) {
		throw new LucidError({
			message: copy("server:plugin.bunny.cdn.purge.failed", {
				data: {
					status: response.status,
					statusText: response.statusText,
				},
			}),
		});
	}
};

const purgeTags = async (options: PluginOptions, tags: string[]) => {
	if (tags.length > MAX_TAG_PURGES) {
		await purgeRequest(options);
		return;
	}
	await Promise.all(tags.map((tag) => purgeRequest(options, tag)));
};

/**
 * Creates a Bunny pull zone adapter that tags cacheable responses and purges them on changes.
 */
const bunnyCdnAdapter = (options: PluginOptions): CdnAdapterInstance => ({
	type: "cdn-adapter",
	key: ADAPTER_KEY,
	url: `https://${options.hostname}`,
	cache: {
		headers: (_context, policy) => ({
			"CDN-Tag": `: ${policy.tags.map(toCacheTag).join(" ")} :`,
		}),
		purge: async (_context, { tags }) => {
			// oxlint-disable-next-line lucid/comments -- in-flight responses can refill the cache after a purge
			// a response still being sent during the purge can refill the cache, so it's purged again
			const repeat = setTimeout(() => {
				purgeTags(options, tags).catch((error: unknown) => {
					logger.error({
						message: "Bunny CDN didn't repeat a purge",
						owner: PLUGIN_KEY,
						data: { tags },
						error,
					});
				});
			}, REPEAT_PURGE_MS);
			if (typeof repeat === "object") repeat.unref?.();

			await purgeTags(options, tags);
		},
	},
});

export default bunnyCdnAdapter;
