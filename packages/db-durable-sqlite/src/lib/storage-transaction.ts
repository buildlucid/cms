import { RpcTarget } from "cloudflare:workers";
import { TRANSACTION_TIMEOUT_MS } from "../constants.js";
import executeQuery from "../utils/execute-query.js";

/** Keeps the storage callback open for this RPC handle. Other requests wait outside the transaction. */
export default class StorageTransaction extends RpcTarget {
	readonly #storage: DurableObjectStorage;
	readonly #ready = Promise.withResolvers<void>();
	readonly #decision = Promise.withResolvers<boolean>();
	readonly #finished: Promise<void>;
	readonly #root: StorageTransaction;
	readonly #deadline: number;
	#child?: StorageTransaction;
	#closed = false;

	private constructor(
		storage: DurableObjectStorage,
		parent?: StorageTransaction,
	) {
		super();
		this.#storage = storage;
		this.#root = parent ? parent.#root : this;
		this.#deadline = parent
			? parent.#deadline
			: Date.now() + TRANSACTION_TIMEOUT_MS;
		this.#finished = storage
			.transaction(async (transaction) => {
				// oxlint-disable-next-line lucid/comments -- storage callbacks block events scheduled outside them
				// Each storage callback blocks events scheduled outside it, including its parent's timer.
				const timer = setTimeout(
					() => this.#root[Symbol.dispose](),
					this.#deadline - Date.now(),
				);
				this.#ready.resolve();
				const commit = await this.#decision.promise;
				clearTimeout(timer);
				if (!commit) {
					await this.#child?.rollback();
					transaction.rollback();
				}
			})
			.finally(() => {
				this.#closed = true;
				if (parent) parent.#child = undefined;
			});
	}

	static async open(
		storage: DurableObjectStorage,
		parent?: StorageTransaction,
	) {
		const transaction = new StorageTransaction(storage, parent);
		if (parent) parent.#child = transaction;
		// oxlint-disable-next-line lucid/comments -- a storage error before the callback must reject the caller
		// A storage error before the callback starts must reject the caller too.
		await Promise.race([transaction.#ready.promise, transaction.#finished]);
		return transaction;
	}

	#assertAvailable() {
		if (this.#closed) {
			throw new Error("The Durable SQLite transaction has closed or expired.");
		}
		if (this.#child) throw new Error("Finish the open savepoint first.");
	}

	query(statement: string, parameters: SqlStorageValue[]) {
		this.#assertAvailable();
		return executeQuery(this.#storage.sql, statement, parameters);
	}

	savepoint() {
		this.#assertAvailable();
		return StorageTransaction.open(this.#storage, this);
	}

	/** A rejection reported by storage is distinct from losing the RPC reply. */
	async commit() {
		try {
			this.#assertAvailable();
			this.#closed = true;
			this.#decision.resolve(true);
			await this.#finished;
			return { committed: true } as const;
		} catch (error) {
			return {
				committed: false,
				message: error instanceof Error ? error.message : String(error),
			} as const;
		}
	}

	rollback() {
		this[Symbol.dispose]();
		return this.#finished;
	}

	/** A lost RPC caller drops its handle without sending an explicit rollback. */
	[Symbol.dispose]() {
		this.#closed = true;
		this.#decision.resolve(false);
	}
}
