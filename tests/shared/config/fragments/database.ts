import {
	definePlugin,
	defineRoute,
	formatApiResponse,
	middleware,
} from "@lucidcms/core";
import { startTransaction } from "@lucidcms/core/extension";
import type { ServiceContext } from "@lucidcms/core/types";

export const DATABASE_ROUTE = "/api/v1/harness/database";

const resetAt = "2026-01-02T03:04:05.678Z";

const counters = (context: ServiceContext, key: string) =>
	context.db.kysely
		.selectFrom("lucid_rate_limit_counters")
		.select(["id", "count"])
		.where("key", "like", `${key}%`)
		.execute();

/**
 * Queries that run inside each setup, including workers whose database is only reachable by RPC.
 * Each probe is served at `DATABASE_ROUTE/<name>` and rolls back its writes.
 */
const probes = {
	/** Upserts once in the transaction and again in a kept savepoint, then rolls both back. */
	upsert: async (context: ServiceContext) => {
		const key = crypto.randomUUID();
		const increment = (scope: ServiceContext) =>
			scope.db.kysely
				.insertInto("lucid_rate_limit_counters")
				.values({ key, count: 1, reset_at: resetAt })
				.onConflict((conflict) =>
					conflict.column("key").doUpdateSet((eb) => ({
						count: eb("lucid_rate_limit_counters.count", "+", 1),
					})),
				)
				.returning(["id", "count", "reset_at"])
				.executeTakeFirstOrThrow();

		await using outer = await startTransaction(context);
		const inserted = await increment(outer.context);
		await using nested = await startTransaction(outer.context);
		const updated = await increment(nested.context);
		await nested.commit();
		const beforeRollback = await counters(outer.context, key);
		await outer.rollback();

		return {
			inserted,
			updated,
			beforeRollback,
			afterRollback: await counters(context, key),
		};
	},
	/** Runs a batch in a savepoint whose second group repeats a key from the first, then rolls the savepoint back. */
	batch: async (context: ServiceContext) => {
		const key = crypto.randomUUID();
		const rows = Array.from({ length: 501 }, (_, i) => ({
			key: `${key}-${i % 500}`,
			count: 1,
			reset_at: resetAt,
		}));
		let insertedBeforeFailure = 0;

		await using outer = await startTransaction(context);
		await using bulk = await startTransaction(outer.context);
		const result = await bulk.context.db
			.batch("harness.counters", rows, (client, group) =>
				client
					.insertInto("lucid_rate_limit_counters")
					.values(group)
					.withPlugin({
						transformQuery: ({ node }) => node,
						async transformResult({ result }) {
							insertedBeforeFailure += Number(result.numAffectedRows);
							return result;
						},
					}),
			)
			.run();
		await bulk.rollback();
		//* the outer transaction must still accept queries after the failed write
		const remaining = await counters(outer.context, key);
		await outer.rollback();

		return {
			insertedBeforeFailure,
			code: result.error?.databaseCode,
			remaining,
		};
	},
	/** Inserts preferences for a user that doesn't exist. */
	"foreign-key": async (context: ServiceContext) => {
		await using transaction = await startTransaction(context);
		const result = await transaction.context.db
			.query("harness.missingUser", (client) =>
				client.insertInto("lucid_user_preferences").values({
					user_id: -1,
					preferences: {},
				}),
			)
			.run();
		await transaction.rollback();

		return { code: result.error?.databaseCode };
	},
	/** Stores nested JSON in the admin's preferences and returns what the database gives back. */
	json: async (context: ServiceContext, userId: number) => {
		const preferences = { previewOpen: { page: true, story: false } };

		await using transaction = await startTransaction(context);
		const stored = await transaction.context.db.kysely
			.insertInto("lucid_user_preferences")
			.values({ user_id: userId, preferences })
			.onConflict((conflict) =>
				conflict.column("user_id").doUpdateSet({ preferences }),
			)
			.returning("preferences")
			.executeTakeFirstOrThrow();
		await transaction.rollback();

		return { preferences: stored.preferences };
	},
};

export type DatabaseProbes = {
	[Name in keyof typeof probes]: Awaited<ReturnType<(typeof probes)[Name]>>;
};

export const harnessDatabase = definePlugin({
	key: "harness-database",
	configure: (draft) => {
		for (const [name, probe] of Object.entries(probes)) {
			draft.http.routes.push(
				defineRoute({
					method: "post",
					path: `${DATABASE_ROUTE}/${name}`,
					schema: {
						body: undefined,
						query: undefined,
						params: undefined,
						response: undefined,
					},
					middleware: [
						middleware.validateCsrf(),
						middleware.authenticate(),
						middleware.permissions(["settings:update"]),
					],
					docs: {
						summary: `Run the ${name} database probe`,
						description: "Harness only. All writes are rolled back.",
						tags: ["harness"],
					},
					handler: async ({ hono, context }) => {
						const data = await probe(context, hono.get("auth").id);
						return hono.json(formatApiResponse(hono, { data }));
					},
				}),
			);
		}
	},
});
