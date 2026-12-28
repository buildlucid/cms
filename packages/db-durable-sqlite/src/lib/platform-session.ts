import { RpcTarget } from "cloudflare:workers";
import executeQuery from "../utils/execute-query.js";
import type PlatformCache from "./platform-cache.js";
import StorageTransaction from "./storage-transaction.js";

/** The only operations a tenant receives. Each new operation checks the grant that opened the session. */
export default class PlatformSession extends RpcTarget {
	readonly #storage: () => DurableObjectStorage;
	readonly #cache: PlatformCache;

	constructor(storage: () => DurableObjectStorage, cache: PlatformCache) {
		super();
		this.#storage = storage;
		this.#cache = cache;
	}

	query(statement: string, parameters: SqlStorageValue[]) {
		const storage = this.#storage();
		return storage.transactionSync(() => {
			const writes = this.#cache.trackWrites();
			const result = writes.run(statement, () =>
				executeQuery(storage.sql, statement, parameters),
			);
			writes.commit();
			return result;
		});
	}

	begin() {
		const storage = this.#storage();
		return StorageTransaction.open(storage, this.#cache.trackWrites());
	}

	/** Records changed content outside a transaction. A transaction has its own. */
	markContentChanged(tags?: string[]) {
		this.#storage();
		this.#cache.markContentChanged(tags);
	}

	databaseSize() {
		return this.#storage().sql.databaseSize;
	}
}
