import type {
	CollectionDocumentKey,
	ContentDocument,
	IsLocalized,
} from "../../../../exports/types.js";
import getSingle from "../../../../services/documents/content/get-single.js";
import type {
	ServiceContext,
	ServiceResponse,
} from "../../../../utils/services/types.js";
import { runToolkitService } from "../../utils.js";
import protectPreview from "../helpers/protect-preview.js";
import { inputSchema } from "./schema.js";
import type { ToolkitDocumentsGetSingleInput } from "./types.js";

export type * from "./types.js";

const createGetSingle =
	(context: ServiceContext) =>
	async <
		TCollectionKey extends CollectionDocumentKey,
		TLocale extends string | undefined = undefined,
	>(
		input: ToolkitDocumentsGetSingleInput<TCollectionKey, TLocale>,
	): ServiceResponse<ContentDocument<
		TCollectionKey,
		IsLocalized<TLocale>
	> | null> => {
		protectPreview(context, input);
		return runToolkitService({
			schema: inputSchema,
			input,
			handler: async (
				data,
			): ServiceResponse<ContentDocument<
				TCollectionKey,
				IsLocalized<TLocale>
			> | null> => {
				const result = await getSingle<
					ContentDocument<TCollectionKey, IsLocalized<TLocale>>
				>(context, {
					collectionKey: input.collectionKey,
					versionType: input.version,
					preview: data.preview ?? undefined,
					locale: data.locale,
					fallbackLocale: data.fallbackLocale,
					depth: data.depth,
					query: data.query,
					actor: { type: "system" },
				});
				if (result.error?.code === "document_not_found") {
					return { error: undefined, data: null };
				}

				return result;
			},
			name: {
				key: "core.toolkit.documents.get.single.error.name",
				defaultMessage: "Documents Toolkit Error",
			},
			message: {
				key: "core.toolkit.documents.get.single.error.message",
				defaultMessage: "Lucid toolkit could not fetch a document.",
			},
		});
	};

export default createGetSingle;
