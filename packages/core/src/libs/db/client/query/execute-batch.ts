import type { KyselyPlugin, QueryId } from "kysely";
import constants from "../../../../constants/constants.js";
import QueryParameterLimitError from "../../query-parameter-limit-error.js";
import type { KyselyDb } from "../../types.js";
import type { QueryExecutionOptions } from "./executor.js";
import { queryNodeTableName } from "./metadata.js";

export type BatchQueryFactory<Item, Output> = (
	db: KyselyDb,
	batch: readonly Item[],
) => {
	withPlugin(plugin: KyselyPlugin): { execute(): Promise<Output[]> };
};

/** Measures the final query after codecs and dialect optimizations, before acquiring a connection. */
const executeBatch = async <Item, Output>(
	db: KyselyDb,
	items: readonly Item[],
	build: BatchQueryFactory<Item, Output>,
	options: {
		execution: QueryExecutionOptions;
		collect: boolean;
		limit: number;
	},
) => {
	const { execution, collect, limit } = options;
	const rows: Output[] = [];
	// oxlint-disable-next-line lucid/comments -- builders from another client would escape the caller's transaction
	// A builder captured from another client would execute outside the caller's transaction.
	const queries = new WeakSet<QueryId>();
	const client = db.withPlugin({
		transformQuery({ node, queryId }) {
			queries.add(queryId);
			return node;
		},
		async transformResult({ result }) {
			return result;
		},
	});
	let size = constants.db.batchSize;
	for (let offset = 0; offset < items.length;) {
		const batch = items.slice(offset, offset + size);
		const length = batch.length;
		const query = build(client, batch);
		// oxlint-disable-next-line lucid/comments -- order matters: preflight last to keep result plugins and write metadata
		// Preflight last so the builder retains its own result plugins and Kysely write metadata.
		const checked = query.withPlugin({
			transformQuery({ node, queryId }) {
				if (!queries.has(queryId)) {
					throw new Error(
						`${execution.method} must build the batch query with the supplied database client.`,
					);
				}
				execution.tableName ??= queryNodeTableName(node);
				const count = db.getExecutor().compileQuery(node, queryId)
					.parameters.length;
				if (count <= limit) return node;
				if (length === 1) {
					throw new QueryParameterLimitError(
						`${execution.method} needs ${count} parameters for one item, exceeding the limit of ${limit}.`,
					);
				}
				size = Math.max(1, Math.floor((length * limit) / count));
				// oxlint-disable-next-line typescript/only-throw-error -- a private signal caught by the batch loop
				throw resize;
			},
			async transformResult({ result }) {
				return result;
			},
		});
		try {
			const result = await checked.execute();
			if (collect) {
				for (const row of result) rows.push(row);
			}
			offset += length;
		} catch (error) {
			if (error !== resize) throw error;
		}
	}
	return rows;
};

// oxlint-disable-next-line lucid/comments -- retrying a sent statement could apply it twice
// Only this private signal can resize the batch. Never retry a statement once sent.
const resize = Symbol("resize");

export default executeBatch;
