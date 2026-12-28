import type { CacheDependencies, ServiceContext } from "@lucidcms/core/types";
import { STORE_CACHE_TAG } from "../constants.js";
import type { PageStore } from "../types.js";
import readCacheTagTokens from "./read-cache-tag-tokens.js";

/** Collects purge tags for pages the runtime keeps or captures KV tokens before the first read of each dependency. */
const trackContentReads = async (
	context: ServiceContext,
	store: PageStore["type"],
	onNoStore: () => void,
) => {
	const tags = new Set<string>();
	let cacheable = true;

	const cache: CacheDependencies = {
		tag: async (...keys) => {
			if (!cacheable) return;
			for (const key of keys) tags.add(key);
			if (store === "runtime") return;
			try {
				await readCacheTagTokens(context, keys);
			} catch (error) {
				cache.noStore();
				throw error;
			}
		},
		noStore: () => {
			if (!cacheable) return;
			cacheable = false;
			onNoStore();
		},
	};
	await cache.tag(STORE_CACHE_TAG);

	return {
		cache,
		tags,
		getTokens: async () => {
			if (!cacheable) return null;
			if (store === "runtime") return {};
			return readCacheTagTokens(context, [...tags]).catch(() => null);
		},
	};
};

export default trackContentReads;
