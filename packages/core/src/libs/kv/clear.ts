import type { ServiceContext } from "../../utils/services/types.js";
import purgeSharedCache from "../runtime/purge-shared-cache.js";
import pageCacheTags from "./page-cache-tags.js";

/** Clear KV and evict pages whose deferred islands or other dependencies were stored there. */
const clearKv = async (context: ServiceContext) => {
	try {
		await context.kv.clear(context);
	} finally {
		await Promise.all([
			context.db.adapter.markContentChanged?.(context.db.kysely),
			context.runtimeContext?.sharedCache &&
				purgeSharedCache(context, pageCacheTags(context), {
					runtimeOnly: true,
				}),
		]);
	}
};

export default clearKv;
