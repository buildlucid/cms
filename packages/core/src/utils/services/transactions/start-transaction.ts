import { randomUUID } from "node:crypto";
import { sql } from "kysely";
import type { ServiceContext } from "../types.js";
import { TransactionScope } from "./scope.js";

/** All supported drivers accept savepoint SQL, including libSQL and migration clients. */
const startSavepoint = async (context: ServiceContext) => {
	const db = context.db.kysely;
	const name = sql.id(`lucid_${randomUUID().replaceAll("-", "")}`);
	await sql`savepoint ${name}`.execute(db);
	return {
		db: context.db,
		commit: async () => {
			await sql`release savepoint ${name}`.execute(db);
		},
		rollback: async () => {
			await sql`rollback to savepoint ${name}`.execute(db);
			await sql`release savepoint ${name}`.execute(db);
		},
	};
};

const startRoot = async (context: ServiceContext) => {
	const transaction = await context.db.kysely.startTransaction().execute();
	return {
		db: context.db.withKysely(transaction),
		commit: () => transaction.commit().execute(),
		rollback: () => transaction.rollback().execute(),
	};
};

/** Starts a transaction or savepoint. Use `await using` to roll back on early return. */
export const startTransaction = async (context: ServiceContext) => {
	const transaction = context.db.isTransaction
		? await startSavepoint(context)
		: await startRoot(context);
	const scope = new TransactionScope(context, transaction.db);
	let state: "open" | "closing" | "closed" = "open";

	const rollback = async () => {
		if (state !== "open") return;
		state = "closing";
		try {
			await transaction.rollback();
		} finally {
			state = "closed";
			await scope.settle(false);
		}
	};

	const scoped: ServiceContext = scope.context;
	return {
		context: scoped,
		async commit() {
			if (state !== "open")
				throw new Error("The transaction is no longer open.");
			state = "closing";
			try {
				await transaction.commit();
			} catch (error) {
				state = "open";
				await rollback();
				throw error;
			}
			state = "closed";
			await scope.settle(true);
		},
		rollback,
		[Symbol.asyncDispose]: rollback,
	};
};
