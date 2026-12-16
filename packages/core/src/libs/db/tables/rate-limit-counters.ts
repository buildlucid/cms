import type { Generated } from "kysely";
import z from "zod";
import type { TimestampRequired } from "../types.js";
import defineCoreTable from "./define-core-table.js";

/** Counts password attempts and, when KV lacks atomic increments, sensitive requests. */
export const rateLimitCountersTable = defineCoreTable(
	"lucid_rate_limit_counters",
	() => ({
		columns: {
			id: { schema: z.number(), type: "primary" },
			key: { schema: z.string(), type: "text" },
			count: { schema: z.number(), type: "integer" },
			reset_at: {
				schema: z.union([z.string(), z.date()]),
				type: "timestamp",
			},
		},
	}),
);

export interface LucidRateLimitCounters {
	id: Generated<number>;
	/** A keyed hash of the account, address or scoped request key. */
	key: string;
	count: number;
	/** When the window ends and the count starts again. */
	reset_at: TimestampRequired;
}
