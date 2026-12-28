import constants from "../../../constants/constants.js";
import cacheKeys from "../../../libs/kv/cache-keys.js";
import purgeSharedCache from "../../../libs/runtime/purge-shared-cache.js";
import type { ServiceContext } from "../../../utils/services/types.js";

/**
 * Clears media files, crops and posters from the shared caches and the responses the host stores.
 * In a transaction they are cleared when it commits, and large batches clear all media.
 */
const purgeSharedMediaCache = async (
	context: ServiceContext,
	ids: number[],
) => {
	if (ids.length === 0) return;
	const tags = ids.map(cacheKeys.sharedCache.mediaSingle);
	await context.db.adapter.markContentChanged?.(context.db.kysely, tags);
	await purgeSharedCache(context, tags, {
		coveredBy: {
			tag: cacheKeys.sharedCache.media,
			limit: constants.media.sharedCachePurgeLimit,
		},
	});
};

export default purgeSharedMediaCache;
