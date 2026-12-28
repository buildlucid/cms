import constants from "../../constants/constants.js";
import { batchAfterCommit } from "../../utils/services/transactions/index.js";
import type { ServiceContext } from "../../utils/services/types.js";
import logger from "../logger/index.js";
import getSharedCaches from "./get-shared-caches.js";

type PurgeOptions = {
	/** Purges this broader tag instead when a transaction names more than `limit` of the tags it covers. */
	coveredBy?: { tag: string; limit: number };
	/** Leaves out the media delivery CDN, for tags that only pages carry. */
	runtimeOnly?: boolean;
};
type Purge = PurgeOptions & { tags: string[] };

const mergeTags = (purges: Purge[]) => {
	const merged = new Set(
		purges.flatMap(({ tags, coveredBy }) => (coveredBy ? [] : tags)),
	);

	const covered = Map.groupBy(purges, ({ coveredBy }) => coveredBy?.tag);
	for (const [broader, group] of covered) {
		if (broader === undefined || merged.has(broader)) continue;

		const tags = new Set(group.flatMap((purge) => purge.tags));
		const overLimit = group.some(
			({ coveredBy }) => coveredBy && tags.size > coveredBy.limit,
		);
		for (const tag of overLimit ? [broader] : tags) merged.add(tag);
	}

	return [...merged];
};

const purgeBatch = batchAfterCommit<Purge>(async (context, purges) => {
	const runtimeTags = mergeTags(purges);
	const cdnTags = mergeTags(purges.filter((purge) => !purge.runtimeOnly));

	await Promise.all(
		getSharedCaches(context).map(async (sharedCache) => {
			const tags =
				sharedCache === context.runtimeContext?.sharedCache
					? runtimeTags
					: cdnTags;
			if (tags.length === 0) return;

			try {
				await sharedCache.purge(context, { tags });
			} catch (error) {
				logger.error({
					message: "The shared cache didn't purge changed responses",
					scope: constants.logScopes.lucid,
					data: { tags },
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
	options?: PurgeOptions,
) => {
	if (tags.length === 0 || getSharedCaches(context).length === 0) return;
	await purgeBatch(context, { ...options, tags });
};

export default purgeSharedCache;
