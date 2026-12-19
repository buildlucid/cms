import type { ServiceContext } from "../../utils/services/types.js";
import purgeSharedCache from "../runtime/purge-shared-cache.js";

/** Clear KV and evict pages whose deferred islands or other dependencies were stored there. */
const clearKv = async (context: ServiceContext) => {
	try {
		await context.kv.clear(context);
	} finally {
		if (context.runtimeContext?.sharedCache) {
			const tags = context.config.http.extensions.flatMap(({ cacheTag }) =>
				cacheTag ? [cacheTag] : [],
			);
			await purgeSharedCache(context, tags, { runtimeOnly: true });
		}
	}
};

export default clearKv;
