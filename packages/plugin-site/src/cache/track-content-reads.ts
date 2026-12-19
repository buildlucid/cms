import type { CacheDependencies, ServiceContext } from "@lucidcms/core/types";
import { STORE_CACHE_TAG } from "../constants.js";
import readCacheTagTokens from "./read-cache-tag-tokens.js";

/** Collects purge tags for shared pages or captures KV tokens before the first read of each dependency. */
const trackContentReads = async (
	context: ServiceContext,
	store: "kv" | "shared",
	onNoStore: () => void,
) => {
	const tags = new Set<string>();
	let cacheable = true;

	const cache: CacheDependencies = {
		tag: async (...keys) => {
			if (!cacheable) return;
			for (const key of keys) tags.add(key);
			if (store === "shared") return;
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
			if (store === "shared") return {};
			return readCacheTagTokens(context, [...tags]).catch(() => null);
		},
	};
};

export default trackContentReads;
