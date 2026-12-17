import {
	type Dialect,
	type Driver,
	type Kysely,
	SqliteAdapter,
	SqliteIntrospector,
} from "kysely";
import type { DurableSqliteDatabase } from "../types.js";
import DurableSqliteConnection from "./connection.js";
import DurableSqliteQueryCompiler from "./query-compiler.js";

/** Compiles Lucid queries as SQLite and runs them through the Durable Object binding. */
export class DurableSqliteDialect implements Dialect {
	readonly #database: DurableSqliteDatabase;

	constructor(database: DurableSqliteDatabase) {
		this.#database = database;
	}

	createAdapter() {
		return new DurableSqliteDialectAdapter();
	}

	createDriver() {
		return new DurableSqliteDriver(this.#database);
	}

	createIntrospector(db: Kysely<unknown>) {
		return new SqliteIntrospector(db);
	}

	createQueryCompiler() {
		return new DurableSqliteQueryCompiler();
	}
}

/** Reads can run concurrently. Storage transactions serialize migrations and their metadata writes. */
class DurableSqliteDialectAdapter extends SqliteAdapter {
	override get supportsMultipleConnections() {
		return true;
	}

	override get supportsTransactionalDdl() {
		return true;
	}
}

/** Tracks checked-out connections so destroying a client also rolls back abandoned transactions. */
class DurableSqliteDriver implements Driver {
	readonly #database: DurableSqliteDatabase;
	readonly #connections = new Set<DurableSqliteConnection>();

	constructor(database: DurableSqliteDatabase) {
		this.#database = database;
	}

	async init() {}

	async acquireConnection() {
		const connection = new DurableSqliteConnection(this.#database);
		this.#connections.add(connection);
		return connection;
	}

	beginTransaction(connection: DurableSqliteConnection) {
		return connection.beginTransaction();
	}

	commitTransaction(connection: DurableSqliteConnection) {
		return connection.commitTransaction();
	}

	rollbackTransaction(connection: DurableSqliteConnection) {
		return connection.rollbackTransaction();
	}

	async releaseConnection(connection: DurableSqliteConnection) {
		this.#connections.delete(connection);
		await connection.close();
	}

	async destroy() {
		await Promise.all(
			Array.from(this.#connections, (connection) =>
				this.releaseConnection(connection),
			),
		);
	}
}
