import {
	buildTableName,
	prefixGeneratedColName,
	resolveRelatedDocumentVersionType,
} from "@lucidcms/core/extension";
import type {
	DocumentVersionType,
	LucidBrickTableName,
	LucidDb,
	LucidDocumentTableName,
	LucidVersionTableName,
	ServiceFn,
} from "@lucidcms/core/types";
import { sql } from "kysely";
import type {
	CollectionConfig,
	RouteSegmentTarget,
} from "../../types/types.js";
import getCollectionDefaultLocale from "../../utils/get-collection-default-locale.js";

const targetKey = (
	collectionKey: string,
	documentId: unknown,
	locale: unknown,
) => `${collectionKey}:${documentId}:${locale}`;

/** Fetches all referenced route segment fields in one query per target collection. */
const fetchRouteSegmentValues: ServiceFn<
	[
		{
			collection: CollectionConfig;
			versionType: Exclude<DocumentVersionType, "revision">;
			targets: RouteSegmentTarget[];
			locales: Array<string | null>;
		},
	],
	Map<string, Record<string, unknown>>
> = async (context, data) => {
	const targetsByCollection = new Map<string, RouteSegmentTarget[]>();

	for (const target of data.targets) {
		const targets = targetsByCollection.get(target.collectionKey) ?? [];
		targets.push(target);
		targetsByCollection.set(target.collectionKey, targets);
	}

	const results = await Promise.all(
		Array.from(targetsByCollection, async ([collectionKey, targets]) => {
			const documentTableRes = buildTableName<LucidDocumentTableName>(
				"document",
				{ collection: collectionKey },
				context.config.db.limits.maxIdentifierBytes,
			);
			const versionTableRes = buildTableName<LucidVersionTableName>(
				"versions",
				{ collection: collectionKey },
				context.config.db.limits.maxIdentifierBytes,
			);
			const fieldsTableRes = buildTableName<LucidBrickTableName>(
				"document-fields",
				{ collection: collectionKey },
				context.config.db.limits.maxIdentifierBytes,
			);
			if (documentTableRes.error) return documentTableRes;
			if (versionTableRes.error) return versionTableRes;
			if (fieldsTableRes.error) return fieldsTableRes;

			const documentTable = documentTableRes.data.name;
			const versionTable = versionTableRes.data.name;
			const fieldsTable = fieldsTableRes.data.name;

			const selectedTargets = targets.filter(
				(target, index) =>
					targets.findIndex(
						(candidate) =>
							candidate.index === target.index &&
							candidate.field === target.field,
					) === index,
			);

			const requiredLocales = [
				...new Set(
					targets.flatMap((target) =>
						target.localized ? data.locales : [target.storageLocale],
					),
				),
			];

			const targetVersionType = resolveRelatedDocumentVersionType({
				collections: context.config.collections,
				sourceCollectionKey: data.collection.key,
				sourceVersionType: data.versionType,
				targetCollectionKey: collectionKey,
			});

			const assignedLocales = requiredLocales.filter(
				(locale) => locale !== null,
			);
			const versions = sql<
				LucidDb[LucidVersionTableName]
			>`${sql.table(versionTable)}`;
			const fields = sql<
				LucidDb[LucidBrickTableName]
			>`${sql.table(fieldsTable)}`;

			const query = context.db.kysely
				.selectFrom(context.db.kysely.dynamic.table(documentTable).as("d"))
				.innerJoin(versions.as("v"), "v.document_id", "d.id")
				.innerJoin(fields.as("f"), "f.document_version_id", "v.id")
				.select([
					"d.id as document_id",
					"f.locale",
					...selectedTargets.map((target) =>
						sql<unknown>`${sql.ref(
							`f.${prefixGeneratedColName(target.field)}`,
						)}`.as(`segment_${target.index}`),
					),
				])
				.where("d.id", "in", [
					...new Set(targets.map((target) => target.documentId)),
				])
				.where("v.type", "=", targetVersionType)
				.where(
					"d.is_deleted",
					"=",
					context.config.db.getDefault("boolean", "false"),
				)
				.where((eb) =>
					assignedLocales.length > 0
						? eb.or([
								eb("f.locale", "is", null),
								eb("f.locale", "in", assignedLocales),
							])
						: eb("f.locale", "is", null),
				);

			const result = await context.db
				.query("pages.route-segment.values.find", () => query)
				.many();

			return result.error
				? result
				: {
						error: undefined,
						data: {
							collectionKey,
							rows: result.data,
						},
					};
		}),
	);
	const failedResult = results.find((result) => result.error);
	if (failedResult?.error) return failedResult;

	const rows = new Map<string, Record<string, unknown>>();
	for (const result of results) {
		if (!result.data) continue;
		for (const row of result.data.rows) {
			if (
				row.locale === null &&
				getCollectionDefaultLocale(
					context.config,
					result.data.collectionKey,
				) !== null
			) {
				const key = targetKey(
					result.data.collectionKey,
					row.document_id,
					getCollectionDefaultLocale(context.config, result.data.collectionKey),
				);
				if (!rows.has(key)) rows.set(key, row);
			}
			rows.set(
				targetKey(result.data.collectionKey, row.document_id, row.locale),
				row,
			);
		}
	}

	return { error: undefined, data: rows };
};

export { targetKey };
export default fetchRouteSegmentValues;
