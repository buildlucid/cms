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
import SchemaTransformer from "./schema-transformer.js";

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
		const schema = new SchemaTransformer();
		return new SqliteIntrospector(
			db.withPlugin({
				transformQuery: ({ node, queryId }) =>
					schema.transformNode(node, queryId),
				transformResult: async ({ result }) => result,
			}),
		);
	}

	createQueryCompiler() {
		return new DurableSqliteQueryCompiler();
	}
}

class DurableSqliteDialectAdapter extends SqliteAdapter {
	override get supportsMultipleConnections() {
		return true;
	}

	override get supportsTransactionalDdl() {
		return true;
	}
}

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
