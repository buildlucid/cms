import { afterCommit } from "../../utils/services/transactions/index.js";
import type { ServiceContext } from "../../utils/services/types.js";
import {
	getNamespaceTokens,
	invalidateNamespace,
	invalidateNamespaces,
} from "./namespaces.js";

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

/** Rotate the cache tag after commit so pre-commit reads use the old namespace. */
export const invalidateHttpCacheTag = (context: ServiceContext, tag: string) =>
	afterCommit(context, (context) =>
		invalidateNamespace(context, toHttpNamespace(tag)),
	);

/** Rotate multiple cache tags after commit. */
export const invalidateHttpCacheTags = (
	context: ServiceContext,
	tags: string[],
) =>
	afterCommit(context, (context) =>
		invalidateNamespaces(context, tags.map(toHttpNamespace)),
	);
