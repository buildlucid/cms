import {
	OperationNodeTransformer,
	QueryNode,
	type QueryId,
	type SelectQueryNode,
	sql,
	TableNode,
} from "kysely";

/** Kysely's SQLite introspector must skip Cloudflare's private tables before calling pragma_table_info. */
export default class SchemaTransformer extends OperationNodeTransformer {
	protected override transformSelectQuery(
		node: SelectQueryNode,
		queryId?: QueryId,
	) {
		const query = super.transformSelectQuery(node, queryId);
		const source = query.from?.froms[0];
		if (
			!source ||
			!TableNode.is(source) ||
			source.table.identifier.name !== "sqlite_master"
		) {
			return query;
		}

		return QueryNode.cloneWithWhere(
			query,
			sql`name NOT GLOB '_cf_*'`.toOperationNode(),
		);
	}
}
