import constants from "../../../constants/constants.js";
import QueryGuardPlugin from "../../../libs/db/client/query/guard-plugin.js";
import QueryWritePlugin from "../../../libs/db/client/query/write-plugin.js";
import logger from "../../../libs/logger/index.js";
import type { ServiceContext } from "../types.js";

type Callback = (context: ServiceContext) => Promise<unknown>;
const callbackErrors = {
	committed: {
		event: "db.after-commit.failed",
		message: "Work queued after commit failed",
	},
	rolledBack: {
		event: "db.after-rollback.failed",
		message: "Work queued after rollback failed",
	},
	unknown: {
		event: "db.after-transaction.failed",
		message: "Work queued after the transaction failed",
	},
};
type Outcome = keyof typeof callbackErrors;
const scope = Symbol.for("@lucidcms/core/transaction");
type ScopedContext = ServiceContext & { [scope]?: TransactionScope };
const currentScope = (context: ScopedContext) => context[scope]?.owner;

/** Keeps work local to a savepoint until its parent accepts it. */
export class TransactionScope {
	readonly context: ServiceContext;
	readonly connection: ServiceContext["db"];
	readonly root: TransactionScope;
	private readonly parent?: TransactionScope;
	private readonly callbacks: Record<Outcome, Callback[]> = {
		committed: [],
		rolledBack: [],
		unknown: [],
	};
	private child?: TransactionScope;
	private state: "open" | "closing" | Outcome = "open";
	/** Set on the root once the transaction is in an unknown state, such as after a savepoint that couldn't roll back. */
	// oxlint-disable-next-line no-unused-private-class-members -- read and set through this.root
	private failed = false;

	constructor(
		readonly outside: ScopedContext,
		db: ServiceContext["db"],
	) {
		this.parent = outside[scope];
		this.root = this.parent?.root ?? this;
		this.connection = this.parent?.connection ?? db;
		if (this.parent) {
			this.parent.assertAvailable();
			//* Keep query plugins added to a copy of the parent client.
			if (db !== this.parent.context.db) {
				const inherited =
					this.parent.context.db.kysely.getExecutor().plugins.length;
				for (const plugin of db.kysely.getExecutor().plugins.slice(inherited)) {
					this.connection = this.connection.withPlugin(plugin);
				}
			}
			this.parent.child = this;
		} else {
			//* The root holds back the client's write listener until it commits, or may have
			//* committed, so the listener never hears about writes a rollback undoes
			const writes = db.findPlugin(QueryWritePlugin);
			if (writes) {
				let wrote = false;
				this.connection = db.withoutPlugin(writes).withPlugin(
					new QueryWritePlugin(() => {
						wrote = true;
					}),
				);
				const notify = async () => {
					if (wrote) writes.onWrite();
				};
				this.callbacks.committed.push(notify);
				this.callbacks.unknown.push(notify);
			}
		}
		//* Only the innermost scope can issue queries on the shared connection.
		const guarded = this.connection.withPlugin(
			new QueryGuardPlugin(() => this.assertAvailable()),
		);
		const scoped: ScopedContext = { ...outside, db: guarded, [scope]: this };
		this.context = scoped;
	}

	get open() {
		return this.state === "open";
	}

	assertAvailable() {
		if (this.root.failed) {
			throw new Error("The transaction failed and can no longer be used.");
		}
		if (!this.open) throw new Error("The transaction is no longer open.");
		if (this.child) throw new Error("Finish the open savepoint first.");
	}

	/** Stops every scope of the transaction from querying or committing again, while rollbacks still run. */
	fail() {
		this.root.failed = true;
	}

	close() {
		this.state = "closing";
	}

	get owner(): TransactionScope {
		return this.state === "committed" && this.parent ? this.parent.owner : this;
	}

	async afterCommit(callback: Callback) {
		if (this.state === "committed") await callback(this.outside);
		else if (this.state === "open") this.callbacks.committed.push(callback);
	}

	afterRollback(callback: Callback) {
		if (this.state === "open") this.callbacks.rolledBack.push(callback);
	}

	async afterTransaction(callback: Callback) {
		if (this.state === "open") {
			this.callbacks.unknown.push(callback);
			this.afterRollback(callback);
		}
		await this.afterCommit(callback);
	}

	async settle(outcome: Outcome, outside = this.outside) {
		this.state = outcome;
		const committed = outcome === "committed";
		if (this.parent) this.parent.child = undefined;
		if (!committed && this.child) await this.child.settle(outcome, outside);
		if (committed && this.parent) {
			this.parent.callbacks.committed.push(...this.callbacks.committed);
			this.parent.callbacks.rolledBack.push(...this.callbacks.rolledBack);
		} else {
			// Only unconditional work is safe if a commit reply was lost.
			const callbacks = this.callbacks[outcome];
			if (outcome === "rolledBack") callbacks.reverse();
			for (const callback of callbacks) {
				try {
					await callback(outside);
				} catch (error) {
					logger.error({
						error,
						...callbackErrors[outcome],
						scope: constants.logScopes.lucid,
					});
				}
			}
		}
		this.callbacks.committed.length = 0;
		this.callbacks.rolledBack.length = 0;
		this.callbacks.unknown.length = 0;
	}
}

/** Runs after commit with a usable context, or immediately outside a transaction. */
export const afterCommit = async (
	context: ServiceContext,
	callback: Callback,
) => {
	const current = currentScope(context);
	if (current) await current.afterCommit(callback);
	else await callback(context);
};

/** Undoes work if the current savepoint or a parent transaction rolls back. */
export const afterRollback = (context: ServiceContext, callback: Callback) => {
	currentScope(context)?.afterRollback(callback);
};

/** Runs once the outer transaction ends, even if this savepoint rolls back. */
export const afterTransaction = (
	context: ServiceContext,
	callback: Callback,
) => {
	return currentScope(context)?.root.afterTransaction(callback);
};

/** Combines successful writes into one batch when the outer transaction commits. */
export const batchAfterCommit = <T>(
	run: (context: ServiceContext, items: T[]) => Promise<void>,
) => {
	const batches = new WeakMap<TransactionScope, Set<{ value: T }>>();
	return async (context: ServiceContext, value: T) => {
		const current = currentScope(context);
		if (!current) return run(context, [value]);

		const root = current.root;
		const batch = batches.get(root) ?? new Set<{ value: T }>();
		batches.set(root, batch);
		const item = { value };
		batch.add(item);
		current.afterRollback(async () => batch.delete(item));
		await current.afterCommit(async (committed) => {
			if (batches.delete(root)) {
				await run(
					committed,
					Array.from(batch, (entry) => entry.value),
				);
			}
		});
	};
};
