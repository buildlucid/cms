import UnknownCommitError from "../../../libs/db/unknown-commit-error.js";
import type { ServiceContext } from "../types.js";
import { transactionOwner } from "./owner.js";
import { TransactionScope } from "./scope.js";

const startSavepoint = async (context: ServiceContext) => {
	const scope = new TransactionScope(context, context.db);
	try {
		const savepoint = await scope.connection.adapter.startSavepoint(
			scope.connection.kysely,
		);
		return { scope, ...savepoint };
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
			rollback: () => transaction.rollback().execute(),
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

	//* Cleanup waits for a commit or rollback that has already started.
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
