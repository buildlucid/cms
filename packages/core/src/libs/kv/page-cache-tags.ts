import type { ServiceContext } from "../../utils/services/types.js";

/** Returns the tags that clear all pages served by the host and HTTP extensions. */
const pageCacheTags = ({ runtimeContext, config }: ServiceContext) => {
	const tags = config.http.extensions.flatMap(({ cacheTag }) =>
		cacheTag ? [cacheTag] : [],
	);
	if (runtimeContext?.hostPageCache) tags.push(runtimeContext.host);
	return tags;
};

export default pageCacheTags;
