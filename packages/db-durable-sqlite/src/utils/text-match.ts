import type { TextMatch } from "@lucidcms/core/types";
import { type SqlBool, sql } from "kysely";
import { MAX_LIKE_PATTERN_BYTES } from "../constants.js";

/** SQLite's lower() and LIKE both fold ASCII. Keep the literal search on the same column. */
const textMatch = ({ reference, operator, value, pattern }: TextMatch) => {
	const patternBytes = new TextEncoder().encode(pattern).byteLength;
	if (patternBytes <= MAX_LIKE_PATTERN_BYTES) {
		return undefined;
	}
	switch (operator) {
		case "contains":
			return sql<SqlBool>`instr(lower(${reference}), lower(${value})) > 0`;
		case "starts-with":
			return sql<SqlBool>`instr(lower(${reference}), lower(${value})) = 1`;
		case "ends-with":
			return sql<SqlBool>`substr(lower(${reference}), -length(${value})) = lower(${value})`;
	}
};

export default textMatch;
