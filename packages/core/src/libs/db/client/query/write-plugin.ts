import {
	type KyselyPlugin,
	type OperationNode,
	type PluginTransformQueryArgs,
	type PluginTransformResultArgs,
	type QueryId,
	type QueryResult,
	RawNode,
	type RootOperationNode,
	SelectQueryNode,
	type UnknownRow,
} from "kysely";

const READ_STATEMENT = /^\s*(select|savepoint|release|rollback)\b/i;

// oxlint-disable-next-line lucid/comments -- Postgres data-modifying with clauses make selects writes
/** Whether a statement only reads. Selects with a data-modifying `with` clause count as writes. */
const isRead = (node: OperationNode): boolean => {
	if (SelectQueryNode.is(node)) {
		return (node.with?.expressions ?? []).every((cte) =>
			isRead(cte.expression),
		);
	}
	if (RawNode.is(node)) return READ_STATEMENT.test(node.sqlFragments[0] ?? "");
	return false;
};

/**
 * Calls `onWrite` after each statement that may have written returns. Plain selects and savepoint
 * statements don't count. Statements it can't read, such as compiled queries, do. Attach with
 * `LucidDatabase.withPlugin()`.
 */
export default class QueryWritePlugin implements KyselyPlugin {
	readonly #reads = new WeakSet<QueryId>();

	constructor(readonly onWrite: () => void) {}

	transformQuery(args: PluginTransformQueryArgs): RootOperationNode {
		if (isRead(args.node)) this.#reads.add(args.queryId);
		return args.node;
	}

	async transformResult(
		args: PluginTransformResultArgs,
	): Promise<QueryResult<UnknownRow>> {
		if (!this.#reads.has(args.queryId)) this.onWrite();
		return args.result;
	}
}
