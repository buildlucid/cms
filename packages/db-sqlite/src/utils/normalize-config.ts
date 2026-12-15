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
	const inTransaction = () =>
		"inTransaction" in database && database.inTransaction === true;
	if (typeof source !== "function" && inTransaction()) {
		throw new Error(
			"Finish the open SQLite transaction before connecting Lucid.",
		);
	}
	activeDatabases.add(database);
	let closed = false;

	return {
		...config,
		database: {
			prepare(sql) {
				if (closed) throw new Error("This SQLite connection has closed.");
				return database.prepare(sql);
			},
			close() {
				if (closed) return;
				closed = true;
				activeDatabases.delete(database);
				if (typeof source === "function") database.close();
				else if (inTransaction()) database.prepare("rollback").run([]);
			},
		} satisfies SqliteDatabase,
	};
};

export default normalizeSqliteConfig;
