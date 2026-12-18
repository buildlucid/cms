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

/** Kysely's SQLite driver, changed only in how a root transaction begins. */
class ImmediateSqliteDriver extends SqliteDriver {
	//* A deferred transaction that reads first fails its write at once when another connection holds or
	//* has since committed a write: SQLite can't wait to upgrade a read lock. Taking the write lock up
	//* front makes it wait for its turn, up to the busy timeout.
	override async beginTransaction(connection: DatabaseConnection) {
		await connection.executeQuery(CompiledQuery.raw("begin immediate"));
	}
}
