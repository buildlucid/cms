import { Buffer } from "node:buffer";
import {
	BinaryOperationNode,
	OperatorNode,
	PrimitiveValueListNode,
	type QueryId,
	type RootOperationNode,
	type SelectQueryNode,
	SqliteQueryCompiler,
	type ValuesNode,
} from "kysely";
import { MAX_QUERY_PARAMETERS, MAX_SQL_STRING_BYTES } from "../constants.js";
import groupUnions from "../utils/group-unions.js";

/** Keeps Lucid's collection queries within workerd's SQL limits in one statement. */
export default class DurableSqliteQueryCompiler extends SqliteQueryCompiler {
	#packLists = false;

	override compileQuery(node: RootOperationNode, queryId: QueryId) {
		const query = super.compileQuery(node, queryId);
		if (query.parameters.length <= MAX_QUERY_PARAMETERS) return query;

		// Only recompile oversized queries, so ordinary reads use SQLite's native bindings.
		this.#packLists = true;
		try {
			return super.compileQuery(node, queryId);
		} finally {
			this.#packLists = false;
		}
	}

	protected override visitSelectQuery(node: SelectQueryNode) {
		super.visitSelectQuery(groupUnions(node));
	}

	protected override visitPrimitiveValueList(node: PrimitiveValueListNode) {
		const parent = this.parentNode;
		if (
			this.#packLists &&
			parent &&
			BinaryOperationNode.is(parent) &&
			OperatorNode.is(parent.operator) &&
			(parent.operator.operator === "in" ||
				parent.operator.operator === "not in") &&
			node.values.length > 1 &&
			node.values.every(
				(value) => typeof value === "string" || Number.isSafeInteger(value),
			)
		) {
			const packed = pack(node.values);
			if (packed !== undefined) {
				this.append("(select value from json_each(");
				this.appendValue(packed);
				this.append("))");
				return;
			}
		}
		super.visitPrimitiveValueList(node);
	}

	/** INSERT … SELECT keeps conflict handling, RETURNING and statement rollback intact. */
	protected override visitValues(node: ValuesNode) {
		const rows = node.values;
		const first = rows[0];
		if (
			!this.#packLists ||
			!first ||
			rows.length < 2 ||
			!rows.every(PrimitiveValueListNode.is) ||
			!rows.every((row) => row.values.every(isJsonParameter))
		) {
			super.visitValues(node);
			return;
		}

		const packed = pack(rows.map((row) => row.values));
		if (packed === undefined) return super.visitValues(node);

		const columns = first.values.map(
			(_, index) => `json_extract(value, '$[${index}]')`,
		);
		this.append(`select ${columns.join(", ")} from json_each(`);
		this.appendValue(packed);
		// SQLite needs a WHERE clause to distinguish ON CONFLICT from a join.
		this.append(") where true");
	}
}

/** Keep the original bindings when a single string would be too large, so batch() can split it. */
const pack = (values: readonly unknown[]) => {
	const json = JSON.stringify(values);
	return Buffer.byteLength(json) <= MAX_SQL_STRING_BYTES ? json : undefined;
};

/** Only pack values SQLite can recover from JSON without changing the binding. */
const isJsonParameter = (value: unknown) =>
	value === null ||
	typeof value === "string" ||
	typeof value === "boolean" ||
	Number.isSafeInteger(value);
