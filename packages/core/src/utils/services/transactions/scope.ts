import constants from "../../../constants/constants.js";
import logger from "../../../libs/logger/index.js";
import type { ServiceContext } from "../types.js";

type Callback = (context: ServiceContext) => Promise<unknown>;
const scope = Symbol.for("@lucidcms/core/transaction");
type ScopedContext = ServiceContext & { [scope]?: TransactionScope };
const currentScope = (context: ScopedContext) => context[scope]?.owner;

/** Keeps work local to a savepoint until its parent accepts it. */
export class TransactionScope {
	readonly context: ServiceContext;
	readonly connection: ServiceContext["db"];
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
		}
		//* Only the innermost scope can issue queries on the shared connection.
		const guarded = this.connection.withPlugin({
			transformQuery: ({ node }) => {
				this.assertAvailable();
				return node;
			},
			transformResult: async ({ result }) => result,
		});
		//* Compiled queries skip transformQuery. Guard only this scope's copy of the client.
		const client = guarded.kysely;
		const execute = client.executeQuery.bind(client);
		client.executeQuery = async (query, options) => {
			this.assertAvailable();
			return execute(query, options);
		};
		const scoped: ScopedContext = { ...outside, db: guarded, [scope]: this };
		this.context = scoped;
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
	const root = currentScope(context)?.root;
	if (!root) return;
	root.afterRollback(callback);
	return root.afterCommit(callback);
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
