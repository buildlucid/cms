import {
	CompiledQuery,
	type DatabaseConnection,
	SqliteDialect,
	type SqliteDialectConfig,
	SqliteDriver,
} from "kysely";

/** Kysely's SQLite dialect, with root transactions that take the write lock when they begin. */
export class ImmediateSqliteDialect extends SqliteDialect {
	readonly #config: SqliteDialectConfig;

	constructor(config: SqliteDialectConfig) {
		super(config);
		this.#config = config;
	}

	override createDriver() {
		return new ImmediateSqliteDriver(this.#config);
	}
}

class ImmediateSqliteDriver extends SqliteDriver {
	// oxlint-disable-next-line lucid/comments -- SQLite can't upgrade read locks while writers wait
	// Deferred transactions fail at once when upgrading a read lock under contention. Begin immediate waits its turn.
	override async beginTransaction(connection: DatabaseConnection) {
		await connection.executeQuery(CompiledQuery.raw("begin immediate"));
	}
}
