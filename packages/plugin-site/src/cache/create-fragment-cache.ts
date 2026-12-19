import { contentCacheTags, getCacheTagTokens } from "@lucidcms/core/extension";
import type { ServiceContext } from "@lucidcms/core/types";
import type { KilnCache } from "@lucidkiln/core";
import { STORE_CACHE_TAG, storeKeys } from "../constants.js";
import type { SiteState } from "../types.js";
import readCacheTagTokens from "./read-cache-tag-tokens.js";
import storeLifetime from "./store-lifetime.js";

type Fragment = { value: string; tokens: Record<string, string> };

/** Kiln's fragment store, shared by every request the site serves, which reads KV with the context of the render's request. */
const createFragmentCache = (): KilnCache<SiteState> => {
	const guards = [
		contentCacheTags.documents,
		contentCacheTags.media,
		contentCacheTags.users,
		STORE_CACHE_TAG,
	];
	const misses = new WeakMap<ServiceContext, Map<string, string>>();
	const missesOf = (context: ServiceContext) => {
		const existing = misses.get(context);
		if (existing) return existing;

		const created = new Map<string, string>();
		misses.set(context, created);
		return created;
	};
	const guardToken = (tokens: Record<string, string>) =>
		guards.map((tag) => tokens[tag] ?? "").join("|");

	return {
		get: async ({ key, state }) => {
			const { context } = state;
			const fragment = await context.kv.get<Fragment>(context, {
				key: storeKeys.fragment(key),
				hash: true,
			});
			const tags = Object.keys(fragment?.tokens ?? {});
			const tokens = await readCacheTagTokens(context, [...guards, ...tags]);
			if (
				fragment &&
				tags.every((tag) => tokens[tag] === fragment.tokens[tag])
			) {
				return fragment.value;
			}

			missesOf(context).set(key, guardToken(tokens));
			return null;
		},
		set: async ({ key, value, seconds, tags, state }) => {
			const { context } = state;
			const missed = missesOf(context);
			const seen = missed.get(key);
			missed.delete(key);

			const tokens = await getCacheTagTokens(context, [...guards, ...tags]);
			if (seen === undefined || guardToken(tokens) !== seen) return;

			await context.kv.set<Fragment>(context, {
				key: storeKeys.fragment(key),
				value: {
					value,
					tokens: Object.fromEntries(
						[...tags, STORE_CACHE_TAG].map((tag) => [tag, tokens[tag] ?? ""]),
					),
				},
				hash: true,
				ttlSeconds: storeLifetime(seconds),
			});
		},
	};
};

export default createFragmentCache;
