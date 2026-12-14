import {
	getNamespaceToken,
	invalidateNamespace,
} from "../../../libs/kv/namespaces.js";
import { afterCommit } from "../../../utils/services/transactions/index.js";
import type { ServiceContext } from "../../../utils/services/types.js";

const AUTH_NAMESPACE = "auth:user";

/**
 * Returns the current auth cache namespace token.
 * User auth cache keys include this token so one namespace update invalidates every entry.
 */
export const getAuthCacheNamespaceToken = (context: ServiceContext) =>
	getNamespaceToken(context, AUTH_NAMESPACE);

/** Invalidates auth caches after commit so concurrent requests cannot cache uncommitted state. */
export const invalidateAuthCache = (context: ServiceContext) =>
	afterCommit(context, (context) =>
		invalidateNamespace(context, AUTH_NAMESPACE),
	);
