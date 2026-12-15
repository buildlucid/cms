import logger from "../../../libs/logger/index.js";

export const transactionOwner = Symbol.for("@lucidcms/core/transaction-owner");

type RootTransaction = { rollback(): Promise<void> };

/** One invocation, job or CLI task owns its root transactions, even when it shares a pool. */
export class TransactionOwner {
	private readonly pending = new Set<Promise<RootTransaction>>();
	private closed = false;

	private assertOpen() {
		if (this.closed) {
			throw new Error("The transaction owner has already closed.");
		}
	}

	async start<T extends RootTransaction>(
		open: (release: () => void) => Promise<T>,
	): Promise<T> {
		this.assertOpen();
		const pending = open(() => this.pending.delete(pending));
		this.pending.add(pending);
		try {
			const transaction = await pending;
			this.assertOpen();
			return transaction;
		} catch (error) {
			this.pending.delete(pending);
			throw error;
		}
	}

	async [Symbol.asyncDispose]() {
		this.closed = true;
		if (!this.pending.size) return;
		logger.warn({
			event: "db.transaction.unfinished",
			message:
				"Database transactions were still outstanding when their owner finished",
			data: { count: this.pending.size },
		});
		//* Release open transactions alongside pending starts, which may be waiting for their connections.
		await Promise.all(
			Array.from(this.pending, async (pending) => {
				const transaction = await pending.catch(() => undefined);
				if (!transaction) return;
				try {
					await transaction.rollback();
				} catch (error) {
					logger.error({
						event: "db.transaction.cleanup.failed",
						message: "Failed to finish an outstanding database transaction",
						error,
					});
				}
			}),
		);
	}
}
