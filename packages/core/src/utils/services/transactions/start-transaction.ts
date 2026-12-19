import UnknownCommitError from "../../../libs/db/unknown-commit-error.js";
import logger from "../../../libs/logger/index.js";
import type { ServiceContext } from "../types.js";
import { transactionOwner } from "./owner.js";
import { TransactionScope } from "./scope.js";

const startSavepoint = async (context: ServiceContext) => {
	const scope = new TransactionScope(context, context.db);
	try {
		const savepoint = await scope.connection.adapter.startSavepoint(
			scope.connection.kysely,
		);
		return {
			scope,
			...savepoint,
			rollback: async () => {
				try {
					await savepoint.rollback();
				} catch (error) {
					// oxlint-disable-next-line lucid/comments -- SQLite may end the transaction, so it must never be reused
					// The failure that led here stays the one reported. SQLite can end the whole transaction
					// after errors such as a full database, so the transaction around the savepoint is in an
					// unknown state, and later queries could run outside it: nothing may use or commit it again
					scope.fail();
					logger.error({
						error,
						event: "db.savepoint.rollback.failed",
						message: "Rolling back a savepoint failed",
					});
				}
			},
		};
	} catch (error) {
		await scope.settle("rolledBack");
		throw error;
	}
};

const startRoot = async (context: ServiceContext) => {
	const transaction = await context.db.kysely.startTransaction().execute();
	try {
		return {
			scope: new TransactionScope(context, context.db.withKysely(transaction)),
			commit: () => transaction.commit().execute(),
			rollback: async () => {
				try {
					await transaction.rollback().execute();
				} catch (error) {
					// oxlint-disable-next-line lucid/comments -- SQLite ends the transaction itself, which fails the rollback
					// Kysely releases the connection either way and nothing was committed, so the failure that
					// led here stays the one reported. SQLite ends a transaction itself after errors such as a
					// full database, which fails the rollback.
					logger.error({
						error,
						event: "db.transaction.rollback.failed",
						message: "Rolling back a transaction failed",
					});
				}
			},
		};
	} catch (error) {
		await transaction.rollback().execute();
		throw error;
	}
};

const openTransaction = async (
	context: ServiceContext,
	release?: () => void,
) => {
	const transaction = context.db.isTransaction
		? await startSavepoint(context)
		: await startRoot(context);
	const { scope } = transaction;

	const discard = async (outcome: "rolledBack" | "unknown" = "rolledBack") => {
		scope.close();
		try {
			await transaction.rollback();
		} finally {
			await scope.settle(outcome);
		}
	};

	const commit = async () => {
		scope.close();
		try {
			await transaction.commit();
		} catch (error) {
			await discard(
				error instanceof UnknownCommitError ? "unknown" : "rolledBack",
			);
			throw error;
		}
		await scope.settle("committed");
	};

	let closing: Promise<void> | undefined;
	const finish = async (operation: () => Promise<void>) => {
		closing = operation();
		try {
			await closing;
		} finally {
			closing = undefined;
			release?.();
		}
	};
	const rollback = async () => {
		if (scope.open) await finish(discard);
		else await closing;
	};
	return {
		context: scope.context,
		async commit() {
			scope.assertAvailable();
			await finish(commit);
		},
		rollback,
		[Symbol.asyncDispose]: rollback,
	};
};

/** Use `tx.context` until commit or rollback. With `await using`, an early return rolls back. */
export const startTransaction = (context: ServiceContext) => {
	const owner = context[transactionOwner];
	if (!owner || context.db.isTransaction) return openTransaction(context);
	return owner.start((release) => openTransaction(context, release));
};
