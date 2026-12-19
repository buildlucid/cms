import constants from "../../../constants/constants.js";
import type { LucidHonoContext } from "../../../types/hono.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import logger from "../../logger/index.js";
import getSharedCaches from "../../runtime/get-shared-caches.js";
import type { SharedCachePolicy } from "../../runtime/types.js";

const REQUEST_HEADERS = [
	constants.headers.requestId,
	"RateLimit-Limit",
	"RateLimit-Remaining",
	"RateLimit-Reset",
];

/** Marks a response as one the shared caches in front of Lucid may keep under the policy. */
const applySharedCache = (
	c: LucidHonoContext,
	context: ServiceContext,
	policy: SharedCachePolicy,
	sharedCaches = getSharedCaches(context),
) => {
	if (sharedCaches.length === 0) return;

	c.set("sharedCachePolicy", policy);
	for (const name of REQUEST_HEADERS) c.header(name, undefined);

	for (const sharedCache of sharedCaches) {
		for (const [name, value] of Object.entries(
			sharedCache.headers(context, policy),
		)) {
			c.header(name, value);
		}
	}
};

/**
 * Allows the runtime to cache a public response. Include the HTTP extension's `cacheTag`
 * in the policy tags so clearing KV purges every page that depends on it. Media delivery CDNs only serve media.
 */
export const applyRuntimeCache = (
	c: LucidHonoContext,
	context: ServiceContext,
	policy: SharedCachePolicy,
) => {
	const cache = context.runtimeContext?.sharedCache;
	if (!cache) return;
	if (
		!context.config.http.extensions.some(
			({ cacheTag }) => cacheTag && policy.tags.includes(cacheTag),
		)
	) {
		logger.warn({
			scope: constants.logScopes.lucid,
			dedupeKey: "http.missing-cache-tag",
			message:
				"Skipped runtime caching. Set cacheTag on the HTTP extension and include that tag in applyRuntimeCache so Lucid can purge the response.",
		});
		return;
	}
	applySharedCache(c, context, policy, [cache]);
};

export default applySharedCache;
