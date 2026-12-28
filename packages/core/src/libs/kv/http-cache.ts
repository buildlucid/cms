import { batchAfterCommit } from "../../utils/services/transactions/index.js";
import type { ServiceContext } from "../../utils/services/types.js";
import purgeSharedCache from "../runtime/purge-shared-cache.js";
import { getNamespaceTokens, invalidateNamespaces } from "./namespaces.js";
import pageCacheTags from "./page-cache-tags.js";

const HTTP_NAMESPACE_PREFIX = "http-cache:";

const toHttpNamespace = (tag: string) => `${HTTP_NAMESPACE_PREFIX}${tag}`;

/**
 * Resolves the namespace token for each cache tag.
 */
export const getHttpCacheNamespaceTokens = async (
	context: ServiceContext,
	tags: string[],
): Promise<Record<string, string>> => {
	const namespaces = Array.from(new Set(tags)).map(toHttpNamespace);
	const namespaceTokens = await getNamespaceTokens(context, namespaces);

	const tagTokenPairs = tags.flatMap((tag) => {
		const token = namespaceTokens[toHttpNamespace(tag)];
		return token === undefined ? [] : [[tag, token] as const];
	});

	return Object.fromEntries(tagTokenPairs);
};

const invalidateBatch = batchAfterCommit<string[]>(async (context, changes) => {
	const tags = [...new Set(changes.flat())];
	await invalidateNamespaces(context, tags.map(toHttpNamespace));
});

/**
 * Clears everything kept under the tags: responses Lucid cached, pages in the runtime's cache and
 * responses the host stores. In a transaction they are cleared when it commits.
 */
export const invalidateHttpCacheTags = async (
	context: ServiceContext,
	tags: string[],
) => {
	if (tags.length === 0) return;
	await context.db.adapter.markContentChanged?.(context.db.kysely, tags);
	await invalidateBatch(context, tags);
	if (
		context.runtimeContext?.sharedCache &&
		pageCacheTags(context).length > 0
	) {
		await purgeSharedCache(context, tags, { runtimeOnly: true });
	}
};
