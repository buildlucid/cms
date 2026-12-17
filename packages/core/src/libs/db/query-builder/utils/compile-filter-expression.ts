import {
	type ComparisonOperatorExpression,
	type ExpressionBuilder,
	type OperandExpression,
	type OperationNodeSource,
	type ReferenceExpression,
	type SqlBool,
	sql,
} from "kysely";
import type {
	FilterObject,
	FilterOperator,
} from "../../../../types/query-params.js";
import textMatch from "../../client/query/text-match.js";
import type { DatabaseConfig, TextMatch } from "../../types.js";

const TEXT_FILTER_OPERATORS: Partial<
	Record<FilterOperator, TextMatch["operator"]>
> = {
	contains: "contains",
	"not-contains": "contains",
	"starts-with": "starts-with",
	"not-starts-with": "starts-with",
	"ends-with": "ends-with",
	"not-ends-with": "ends-with",
};

/** Maps public hyphenated operators to Kysely's SQL operator tokens. */
const comparisonOperator = (
	operator: FilterOperator,
): ComparisonOperatorExpression => {
	if (operator === "not-in") return "not in";
	if (operator === "is-not") return "is not";
	return operator as ComparisonOperatorExpression;
};

/** Compiles public filters with adapter-aware case handling and safe patterns. */
const compileFilterExpression = <DB, Table extends keyof DB>(params: {
	eb: ExpressionBuilder<DB, Table>;
	reference: ReferenceExpression<DB, Table>;
	filter: FilterObject;
	database: Pick<DatabaseConfig, "caseInsensitiveLikeOperator" | "textMatch">;
}): OperandExpression<SqlBool> => {
	const operator =
		params.filter.operator ??
		(Array.isArray(params.filter.value)
			? "in"
			: params.filter.value === null
				? "is"
				: "=");

	const match = TEXT_FILTER_OPERATORS[operator];
	if (!match) {
		return params.eb(
			params.reference,
			comparisonOperator(operator),
			params.filter.value,
		);
	}

	//* textMatch takes an expression, so resolve column names and factories first
	const { reference, eb } = params;
	let column: OperationNodeSource;
	if (typeof reference === "string") column = sql.ref(reference);
	else if (typeof reference === "function") column = reference(eb);
	else column = reference;

	return textMatch({
		database: params.database,
		reference: column,
		operator: match,
		value: Array.isArray(params.filter.value)
			? params.filter.value.join(",")
			: String(params.filter.value ?? ""),
		negated: operator.startsWith("not-"),
	});
};

export default compileFilterExpression;
