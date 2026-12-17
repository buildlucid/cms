import { type OperationNodeSource, type SqlBool, sql } from "kysely";
import type { DatabaseConfig, TextMatch } from "../../types.js";

/** Compiles a literal text search, including the escaped pattern an adapter may need to measure. */
const textMatch = ({
	database,
	reference,
	operator,
	value,
	negated = false,
}: {
	database: Pick<DatabaseConfig, "caseInsensitiveLikeOperator" | "textMatch">;
	reference: OperationNodeSource;
	operator: TextMatch["operator"];
	value: string;
	negated?: boolean;
}) => {
	const escaped = value
		.replaceAll("!", "!!")
		.replaceAll("%", "!%")
		.replaceAll("_", "!_");
	const pattern = `${operator === "starts-with" ? "" : "%"}${escaped}${operator === "ends-with" ? "" : "%"}`;
	const match = database.textMatch?.({ reference, operator, value, pattern });
	if (match) return negated ? sql<SqlBool>`not (${match})` : match;

	const like = sql.raw(
		`${negated ? "not " : ""}${database.caseInsensitiveLikeOperator}`,
	);
	return sql<SqlBool>`${reference} ${like} ${pattern} escape '!'`;
};

export default textMatch;
