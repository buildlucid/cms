import constants from "../../../constants/constants.js";
import logger from "../../../libs/logger/index.js";
import type { ServiceContext } from "../types.js";

type Callback = (context: ServiceContext) => Promise<unknown>;
const scope = Symbol.for("@lucidcms/core/transaction");
type ScopedContext = ServiceContext & { [scope]?: TransactionScope };

/** Keeps work local to a savepoint until its parent accepts it. */
export class TransactionScope {
	readonly context: ScopedContext;
	readonly root: TransactionScope;
	private readonly parent?: TransactionScope;
	private readonly commits: Callback[] = [];
	private readonly rollbacks: Callback[] = [];
	private child?: TransactionScope;
	private state: "open" | "closing" | "committed" | "rolledBack" = "open";

	constructor(
		readonly outside: ScopedContext,
		db: ServiceContext["db"],
	) {
		this.parent = outside[scope];
		this.root = this.parent?.root ?? this;
		if (this.parent) {
			this.parent.assertAvailable();
			this.parent.child = this;
			//* Kysely closes root transactions, but a released savepoint still shares its parent's connection.
			db = db.withPlugin({
				transformQuery: ({ node }) => {
					if (!this.open) throw new Error("The savepoint is no longer open.");
					return node;
				},
				transformResult: async ({ result }) => result,
			});
		}
		this.context = { ...outside, db, [scope]: this };
	}

	get open() {
		return this.state === "open";
	}

	assertAvailable() {
		if (!this.open) throw new Error("The transaction is no longer open.");
		if (this.child) throw new Error("Finish the open savepoint first.");
	}

	close() {
		this.state = "closing";
	}

	get owner(): TransactionScope {
		return this.state === "committed" && this.parent ? this.parent.owner : this;
	}

	async afterCommit(callback: Callback) {
		if (this.state === "committed") await callback(this.outside);
		else if (this.state === "open") this.commits.push(callback);
	}

	afterRollback(callback: Callback) {
		if (this.state === "open") this.rollbacks.push(callback);
	}

	async settle(committed: boolean, outside = this.outside) {
		this.state = committed ? "committed" : "rolledBack";
		if (this.parent) this.parent.child = undefined;
		if (!committed && this.child) await this.child.settle(false, outside);
		if (committed && this.parent) {
			this.parent.commits.push(...this.commits);
			this.parent.rollbacks.push(...this.rollbacks);
		} else {
			const callbacks = committed ? this.commits : this.rollbacks.reverse();
			for (const callback of callbacks) {
				try {
					await callback(outside);
				} catch (error) {
					logger.error({
						error,
						event: committed
							? "db.after-commit.failed"
							: "db.after-rollback.failed",
						message: committed
							? "Work queued after commit failed"
							: "Work queued after rollback failed",
						scope: constants.logScopes.lucid,
					});
				}
			}
		}
		this.commits.length = 0;
		this.rollbacks.length = 0;
	}
}

/** Runs after commit with a usable context, or immediately outside a transaction. */
export const afterCommit = async (
	context: ScopedContext,
	callback: Callback,
) => {
	const current = context[scope]?.owner;
	if (current) await current.afterCommit(callback);
	else await callback(context);
};

/** Undoes work if the current savepoint or a parent transaction rolls back. */
export const afterRollback = (context: ScopedContext, callback: Callback) => {
	context[scope]?.owner.afterRollback(callback);
};

/** Runs once the outer transaction ends, even if this savepoint rolls back. */
export const afterTransaction = (
	context: ScopedContext,
	callback: Callback,
) => {
	const root = context[scope]?.root;
	if (!root) return;
	root.afterRollback(callback);
	return root.afterCommit(callback);
};

/** Combines successful writes into one batch when the outer transaction commits. */
export const batchAfterCommit = <T>(
	run: (context: ServiceContext, items: T[]) => Promise<void>,
) => {
	const batches = new WeakMap<TransactionScope, Set<{ value: T }>>();
	return async (context: ScopedContext, value: T) => {
		const current = context[scope]?.owner;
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
