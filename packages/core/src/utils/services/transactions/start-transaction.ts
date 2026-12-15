import { randomUUID } from "node:crypto";
import { sql } from "kysely";
import type { ServiceContext } from "../types.js";
import { TransactionScope } from "./scope.js";

/** Savepoint SQL also works with libSQL and Kysely's migration clients. */
const startSavepoint = async (context: ServiceContext) => {
	const name = sql.id(`lucid_${randomUUID().replaceAll("-", "")}`);
	const scope = new TransactionScope(context, context.db);
	const db = scope.connection.kysely;
	try {
		await sql`savepoint ${name}`.execute(db);
	} catch (error) {
		await scope.settle(false);
		throw error;
	}
	return {
		scope,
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
		scope: new TransactionScope(context, context.db.withKysely(transaction)),
		commit: () => transaction.commit().execute(),
		rollback: () => transaction.rollback().execute(),
	};
};

/** Use `tx.context` until commit or rollback. With `await using`, an early return rolls back. */
export const startTransaction = async (context: ServiceContext) => {
	const transaction = context.db.isTransaction
		? await startSavepoint(context)
		: await startRoot(context);
	const { scope } = transaction;

	const discard = async () => {
		scope.close();
		try {
			await transaction.rollback();
		} finally {
			await scope.settle(false);
		}
	};

	const rollback = async () => {
		if (scope.open) await discard();
	};
	return {
		context: scope.context,
		async commit() {
			scope.assertAvailable();
			scope.close();
			try {
				await transaction.commit();
			} catch (error) {
				await discard();
				throw error;
			}
			await scope.settle(true);
		},
		rollback,
		[Symbol.asyncDispose]: rollback,
	};
};
