import collections from "../../libs/collection/collections.js";
import type { FieldAccessActor } from "../../libs/collection/field-access/types.js";
import type { CollectionSchemaTable } from "../../libs/collection/schema/types.js";
import type {
	DocumentVersionType,
	LucidBrickTableName,
	LucidPreviewDraftContent,
} from "../../libs/db/tables/index.js";
import { documentBricksFormatter } from "../../libs/formatters/index.js";
import type { DocumentRefVersionTypeResolver } from "../../libs/refs/documents/types.js";
import type { RefResourceSelection, RefTarget } from "../../libs/refs/types.js";
import type { DocumentQueryResponse } from "../../libs/repositories/documents.js";
import type {
	InternalDocumentBrick,
	InternalDocumentField,
	Refs,
} from "../../types/response.js";
import { getBaseUrl } from "../../utils/helpers/index.js";
import type { ServiceFn } from "../../utils/services/types.js";
import resolveDocumentRefs from "../documents/helpers/resolve-document-refs.js";
import buildDraftTables from "./helpers/build-draft-tables.js";

/** Format the fields and bricks selected with the document, applying a matching preview draft first. */
const getMultiple: ServiceFn<
	[
		{
			document: DocumentQueryResponse;
			bricksSchema: CollectionSchemaTable<LucidBrickTableName>[];
			/** The version type to use for any custom field relation refs  */
			versionType: Exclude<DocumentVersionType, "revision">;
			resolveVersionType?: DocumentRefVersionTypeResolver;
			/** Response ref resources to expose. Defaults to all resources. */
			refResources?: RefResourceSelection;
			/** Content API responses flatten nested relation ref fields and leave out user emails; internal responses keep both. */
			content?: boolean;
			/** Restricts hydrated document relation refs for external integrations. */
			allowedDocumentCollectionKeys?: string[];
			/** Built-in document refs contributed outside custom field storage. */
			refTargets?: Iterable<RefTarget>;
			/** Leaves out refs only hidden fields point at and related documents' hidden fields. */
			reader?: FieldAccessActor;
			/** Unsaved preview content to format in place of the version's stored rows. */
			draft?: LucidPreviewDraftContent | null;
		},
	],
	{
		bricks: Array<InternalDocumentBrick>;
		fields: Array<InternalDocumentField>;
		refs: Refs | null;
	}
> = async (context, data) => {
	const { document, bricksSchema } = data;

	const [collectionRes, collectionsRes] = await Promise.all([
		collections.getSingle(context, { key: document.collection_key }),
		collections.getAll(context, {}),
	]);
	if (collectionRes.error) return collectionRes;
	if (collectionsRes.error) return collectionsRes;

	const refResources =
		data.refResources === undefined ? "all" : data.refResources;
	const bricksQuery =
		data.draft && document.version_id
			? {
					...document,
					...buildDraftTables({
						collection: collectionRes.data,
						documentId: document.id,
						versionId: document.version_id,
						draft: data.draft,
						bricksSchema,
						config: context.config,
					}),
				}
			: document;

	const baseUrl = getBaseUrl(context);
	const refsRes = await resolveDocumentRefs(context, {
		collection: collectionRes.data,
		collections: collectionsRes.data,
		brickSchema: bricksSchema,
		responses: [bricksQuery],
		versionType: data.versionType,
		resolveVersionType: data.resolveVersionType,
		refResources,
		refTargets: data.refTargets,
		allowedDocumentCollectionKeys: data.allowedDocumentCollectionKeys,
		host: baseUrl,
		content: data.content,
		reader: data.reader,
	});
	if (refsRes.error) return refsRes;

	return {
		error: undefined,
		data: {
			bricks: documentBricksFormatter.formatMultiple({
				bricksQuery,
				bricksSchema,
				refs: refsRes.data.hydratedRefs,
				collection: collectionRes.data,
				config: context.config,
				host: baseUrl,
				sourceHashes: data.content !== true,
			}),
			fields: documentBricksFormatter.formatDocumentFields({
				bricksQuery,
				bricksSchema,
				refs: refsRes.data.hydratedRefs,
				collection: collectionRes.data,
				config: context.config,
				host: baseUrl,
				sourceHashes: data.content !== true,
			}),
			refs: refsRes.data.refs ?? null,
		},
	};
};

export default getMultiple;
