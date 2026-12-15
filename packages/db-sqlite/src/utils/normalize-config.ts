import Database from "better-sqlite3";
import type { SqliteDatabase } from "kysely";
import type { SqliteAdapterOptions } from "../types.js";
import cacheStatements from "./cache-statements.js";

export const DEFAULT_SQLITE_DATABASE = "./db.sqlite";

//* Each Kysely client serializes its own queries, so two clients must never use the same handle.
const activeDatabases = new WeakSet<SqliteDatabase>();

/** Lucid owns the databases it opens by path or factory. Callers own handles they pass directly. */
const normalizeSqliteConfig = async (config: SqliteAdapterOptions) => {
	const source = config.database ?? DEFAULT_SQLITE_DATABASE;
	if (typeof source === "string") {
		return { ...config, database: cacheStatements(new Database(source)) };
	}

	const database = typeof source === "function" ? await source() : source;
	if (activeDatabases.has(database)) {
		throw new Error(
			"This SQLite database is already in use. Pass a file path or a factory that opens a new database for each connection.",
		);
	}
	activeDatabases.add(database);

	return {
		...config,
		database: {
			prepare: (sql) => database.prepare(sql),
			close() {
				activeDatabases.delete(database);
				if (typeof source === "function") database.close();
			},
		} satisfies SqliteDatabase,
	};
};

export default normalizeSqliteConfig;
