import type {
	DatabaseAdapterCreator,
	DatabaseAdapterFactory,
	DatabaseAdapterOptionsFactory,
} from "@lucidcms/core/types";
import type { SqliteDialectConfig } from "kysely";
import type { SqliteAdapter } from "./adapter.js";

/** SQLite connection options accepted by the sqlite factory. */
export type SqliteAdapterOptions = Omit<SqliteDialectConfig, "database"> & {
	/**
	 * Lucid opens and closes the database for a path (default ./db.sqlite) or factory.
	 * A native handle supports one connection at a time and you close it yourself.
	 */
	database?: SqliteDialectConfig["database"] | string;
};

export type SqliteAdapterOptionsFactory =
	DatabaseAdapterOptionsFactory<SqliteAdapterOptions>;

export type SqliteAdapterCreator = {
	(config?: SqliteAdapterOptions): SqliteAdapter;
	(config: SqliteAdapterOptionsFactory): DatabaseAdapterFactory<SqliteAdapter>;
} & DatabaseAdapterCreator<SqliteAdapter>;
