import constants from "../../constants/constants.js";
import { batchAfterCommit } from "../../utils/services/transactions/index.js";
import type { ServiceContext } from "../../utils/services/types.js";
import logger from "../logger/index.js";
import getSharedCaches from "./get-shared-caches.js";

type PendingPurge = {
	tags: Set<string>;
	covered: Map<string, { limit: number; tags: Set<string> }>;
};

/** Use the broader tag if it is already queued or its covered tags exceed their limit. */
const resolveTags = (pending: PendingPurge) => {
	const tags = new Set(pending.tags);
	for (const [broader, covered] of pending.covered) {
		if (tags.has(broader) || covered.tags.size > covered.limit) {
			tags.add(broader);
		} else {
			for (const tag of covered.tags) tags.add(tag);
		}
	}
	return [...tags];
};

type Purge = { tags: string[]; options?: { coveredBy: string; limit: number } };

const purgeBatch = batchAfterCommit<Purge>(async (committed, changes) => {
	const sharedCaches = getSharedCaches(committed);
	const pending: PendingPurge = { tags: new Set(), covered: new Map() };
	for (const { tags, options } of changes) {
		if (options) {
			const covered = pending.covered.get(options.coveredBy) ?? {
				limit: options.limit,
				tags: new Set<string>(),
			};
			for (const added of tags) covered.tags.add(added);
			pending.covered.set(options.coveredBy, covered);
		} else {
			for (const added of tags) pending.tags.add(added);
		}
	}
	const purged = resolveTags(pending);
	await Promise.all(
		sharedCaches.map(async (sharedCache) => {
			try {
				await sharedCache.purge(committed, { tags: purged });
			} catch (error) {
				logger.error({
					message: "The shared cache didn't purge changed responses",
					scope: constants.logScopes.lucid,
					data: { tags: purged },
					error,
				});
			}
		}),
	);
});

/** Purges tags from successful writes together after commit. */
const purgeSharedCache = async (
	context: ServiceContext,
	tags: string[],
	options?: Purge["options"],
) => {
	if (tags.length === 0 || getSharedCaches(context).length === 0) return;
	await purgeBatch(context, { tags, options });
};

export default purgeSharedCache;
