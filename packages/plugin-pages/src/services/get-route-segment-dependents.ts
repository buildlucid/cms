import {
	buildTableName,
	prefixGeneratedColName,
} from "@lucidcms/core/extension";
import type {
	CollectionTableNames,
	DocumentVersionType,
	LucidBrickTableName,
	ServiceFn,
} from "@lucidcms/core/types";
import { sql } from "kysely";

export type RouteSegmentDependent = {
	document_id: number;
	document_version_id: number;
	version_type: Exclude<DocumentVersionType, "revision">;
};

/** Finds non-binned page versions of the given types whose route segments reference the target documents. */
const getRouteSegmentDependents: ServiceFn<
	[
		{
			collectionKey: string;
			relationKeys: string[];
			targetCollectionKey: string;
			targetDocumentIds: number[];
			versionTypes: Array<Exclude<DocumentVersionType, "revision">>;
			tables: CollectionTableNames;
		},
	],
	RouteSegmentDependent[]
> = async (context, data) => {
	if (data.relationKeys.length === 0 || data.versionTypes.length === 0) {
		return { error: undefined, data: [] };
	}

	const relationAlias = "segment_relation";
	const versionAlias = "source_version";
	const documentAlias = "source_document";
	const versions = new Map<number, RouteSegmentDependent>();
	for (const relationKey of data.relationKeys) {
		const tableRes = buildTableName<LucidBrickTableName>(
			"cf_relation",
			{
				collection: data.collectionKey,
				fieldPath: [relationKey],
			},
			context.config.db.limits.maxIdentifierBytes,
		);
		if (tableRes.error) return tableRes;
		const relationTable = tableRes.data.name;

		const rowsRes = await context.db
			.batch(
				"pages.route-segment.dependents.find",
				data.targetDocumentIds,
				(db, ids) =>
					db
						.selectFrom(`${relationTable} as ${relationAlias}`)
						.innerJoin(
							`${data.tables.version} as ${versionAlias}`,
							`${versionAlias}.id`,
							`${relationAlias}.document_version_id`,
						)
						.innerJoin(
							`${data.tables.document} as ${documentAlias}`,
							`${documentAlias}.id`,
							`${versionAlias}.document_id`,
						)
						.select([
							`${versionAlias}.id as document_version_id`,
							`${versionAlias}.document_id`,
							`${versionAlias}.type as version_type`,
						])
						.where(
							sql<boolean>`${sql.ref(
								`${relationAlias}.${prefixGeneratedColName("collection_key")}`,
							)} = ${data.targetCollectionKey}`,
						)
						.where(
							sql.ref<number>(
								`${relationAlias}.${prefixGeneratedColName("document_id")}`,
							),
							"in",
							ids,
						)
						.where(sql<boolean>`${sql.ref(`${relationAlias}.locale`)} is null`)
						.where(sql<boolean>`${sql.ref(`${relationAlias}.position`)} = 0`)
						.where(`${versionAlias}.type`, "in", data.versionTypes)
						.where(
							`${documentAlias}.is_deleted`,
							"=",
							context.config.db.getDefault("boolean", "false"),
						),
			)
			.many();
		if (rowsRes.error) return rowsRes;

		for (const row of rowsRes.data) {
			versions.set(row.document_version_id, row);
		}
	}

	return { error: undefined, data: [...versions.values()] };
};

export default getRouteSegmentDependents;
