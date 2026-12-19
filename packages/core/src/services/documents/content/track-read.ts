import contentCacheTags from "../../../libs/kv/content-cache-tags.js";
import type {
	ContentReadMultipleQueryParams,
	ContentReadSingleQueryParams,
} from "../../../schemas/documents.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import type { ContentDocumentVersionInput } from "./types.js";

/** Register dependencies before the lookup, even when no document matches. */
const trackRead = (
	context: ServiceContext,
	data: ContentDocumentVersionInput & {
		collectionKey: string;
		query: ContentReadSingleQueryParams | ContentReadMultipleQueryParams;
	},
) => {
	if (data.preview != null || data.versionId != null) {
		context.cache?.noStore();
		return;
	}
	return context.cache?.tag(
		...contentCacheTags.read(
			context.config.collections,
			data.collectionKey,
			data.versionType,
			data.query,
		),
	);
};

export default trackRead;
