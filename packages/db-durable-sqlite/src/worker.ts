import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";
import { DATABASE_EXPORT } from "./constants.js";
import StorageTransaction from "./lib/storage-transaction.js";
import type { DurableSqlitePlacement } from "./types.js";
import executeQuery from "./utils/execute-query.js";
import getDatabase from "./utils/get-database.js";

/** One named Durable Object owns one SQLite database. Only SQL and its bound values cross RPC. */
export class LucidSqlite extends DurableObject {
	query(statement: string, parameters: SqlStorageValue[]) {
		return executeQuery(this.ctx.storage.sql, statement, parameters);
	}

	begin() {
		return StorageTransaction.open(this.ctx.storage);
	}

	/** Bytes the database uses, as Cloudflare counts them against the storage limit. */
	databaseSize() {
		return this.ctx.storage.sql.databaseSize;
	}

	/** Reset this dedicated database atomically, including tables that reference each other. */
	reset() {
		return this.ctx.storage.deleteAll();
	}
}

/** Private service binding for local commands that need the deployed database, which it reaches with the caller's placement. */
export class LucidSqliteService extends WorkerEntrypoint {
	getByName(
		name: string,
		placement: DurableSqlitePlacement,
	): Promise<DurableObjectStub<LucidSqlite>> {
		return getDatabase(this.ctx.exports, DATABASE_EXPORT, name, placement);
	}
}
