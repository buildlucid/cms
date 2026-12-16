import { sql } from "kysely";
import type { LucidDatabase } from "../db/client/index.js";
import { rateLimitCountersTable } from "../db/tables/rate-limit-counters.js";
import StaticRepository from "./parents/static-repository.js";

export default class RateLimitCountersRepository extends StaticRepository<"lucid_rate_limit_counters"> {
	constructor(db: LucidDatabase) {
		super(db, rateLimitCountersTable);
	}

	// ----------------------------------------
	// upserts
	/** Counts requests atomically. Password checks stop reserving attempts at the limit so successful checks can be refunded. */
	async increment(props: { key: string; limit?: number; windowMs: number }) {
		const now = new Date();
		const resetAt = new Date(now.getTime() + props.windowMs).toISOString();
		const windowOver = sql<boolean>`lucid_rate_limit_counters.reset_at <= ${now.toISOString()}`;

		const query = this.db
			.insertInto("lucid_rate_limit_counters")
			.values({ key: props.key, count: 1, reset_at: resetAt })
			.onConflict((conflict) => {
				const update = conflict.column("key").doUpdateSet({
					count: sql<number>`case when ${windowOver} then 1 else lucid_rate_limit_counters.count + 1 end`,
					reset_at: sql<string>`case when ${windowOver} then ${resetAt} else lucid_rate_limit_counters.reset_at end`,
				});
				return props.limit === undefined
					? update
					: update.where(
							sql<boolean>`${windowOver} or lucid_rate_limit_counters.count < ${props.limit}`,
						);
			})
			.returning(["count", "reset_at"]);

		const exec = await this.executeQuery(() => query.executeTakeFirst(), {
			method: "increment",
		});
		if (exec.response.error) return exec.response;

		const row = exec.response.data;

		return {
			error: undefined,
			data: row ? { count: row.count, resetAt: row.reset_at } : undefined,
		};
	}

	// ----------------------------------------
	// updates
	/** Refunds an attempt only within its original window, preserving the next window's count. */
	async refund(props: { key: string; resetAt: string | Date }) {
		const query = this.db
			.updateTable("lucid_rate_limit_counters")
			.set({
				count: sql<number>`count - 1`,
			})
			.where("key", "=", props.key)
			.where("reset_at", "=", props.resetAt)
			.where("count", ">", 0)
			.returning("id");

		const exec = await this.executeQuery(() => query.executeTakeFirst(), {
			method: "refund",
		});
		if (exec.response.error) return exec.response;

		return { error: undefined, data: exec.response.data !== undefined };
	}
}
