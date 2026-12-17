import type { LucidSqlite } from "./worker.js";

/** Selects one SQLite database in a Durable Object namespace. */
export type DurableSqliteAdapterOptions = {
	/** Namespace binding. Defaults to LUCID_DB. */
	binding?: string;
	/** Stable object name. Changing it selects another database. Defaults to lucid. */
	name?: string;
	/** Another Worker exporting LucidSqlite, for a shared database. */
	worker?: string;
};

/** The RPC stub for one named LucidSqlite object. */
export type DurableSqliteDatabase = DurableObjectStub<LucidSqlite>;
