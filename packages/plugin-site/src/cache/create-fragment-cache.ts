import { contentCacheTags, getCacheTagTokens } from "@lucidcms/core/extension";
import type { KilnCache } from "@lucidkiln/core";
import { STORE_CACHE_TAG, storeKeys } from "../constants.js";
import type { SiteState } from "../types.js";
import readCacheTagTokens from "./read-cache-tag-tokens.js";
import storeLifetime from "./store-lifetime.js";

type Fragment = {
	expiresAt: number;
	value: string;
	tokens: Record<string, string>;
};

/** Kiln's fragment store, shared by every request the site serves, which reads KV with the context of the render's request. */
const createFragmentCache = (): KilnCache<SiteState> => {
	const guards = [
		contentCacheTags.documents,
		contentCacheTags.media,
		contentCacheTags.users,
		STORE_CACHE_TAG,
	];

	return {
		get: async ({ key, state }) => {
			const { context } = state;
			const fragment = await context.kv.get<Fragment>(context, {
				key: storeKeys.fragment(key, context.cacheGeneration),
				hash: true,
			});
			const tags = Object.keys(fragment?.tokens ?? {});
			const tokens = await readCacheTagTokens(context, [...guards, ...tags]);
			if (
				fragment &&
				fragment.expiresAt > Date.now() &&
				tags.every((tag) => tokens[tag] === fragment.tokens[tag])
			) {
				return fragment.value;
			}

			return null;
		},
		set: async ({ key, value, seconds, tags, state }) => {
			const { context } = state;
			const keys = [...guards, ...tags];
			const seen = await readCacheTagTokens(context, keys).catch(() => null);
			if (!seen) return;
			const current = await getCacheTagTokens(context, keys);
			if (keys.some((tag) => seen[tag] !== current[tag])) return;

			const { ttlSeconds, expiresAt } = storeLifetime(seconds);
			await context.kv.set<Fragment>(context, {
				key: storeKeys.fragment(key, context.cacheGeneration),
				value: {
					value,
					expiresAt,
					tokens: Object.fromEntries(
						[...tags, STORE_CACHE_TAG].map((tag) => [tag, seen[tag] ?? ""]),
					),
				},
				hash: true,
				ttlSeconds,
			});
		},
	};
};

export default createFragmentCache;
