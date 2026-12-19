import path from "node:path";
import {
	createDatabaseAdapterCreator,
	DatabaseAdapter,
} from "@lucidcms/core/extension";
import type {
	DatabaseConfig,
	DatabaseConnection,
	DatabaseErrorCode,
	DatabaseLimits,
	EnvironmentVariables,
	KyselyDb,
	LucidDb,
} from "@lucidcms/core/types";
import { type ColumnDataType, Kysely, sql } from "kysely";
import { jsonArrayFrom } from "kysely/helpers/sqlite";
import packageJson from "../package.json" with { type: "json" };
import { ImmediateSqliteDialect } from "./lib/kysely-sqlite.js";
import type {
	SqliteAdapterCreator,
	SqliteAdapterOptions,
	SqliteAdapterOptionsFactory,
} from "./types.js";
import createSqliteAdapter from "./utils/create-adapter.js";
import inferSchema from "./utils/infer-schema.js";
import normalizeSqliteConfig, {
	DEFAULT_SQLITE_DATABASE,
} from "./utils/normalize-config.js";

/** SQLite connections backed by a file or an in-memory database. */
export class SqliteAdapter extends DatabaseAdapter {
	readonly #options: SqliteAdapterOptions | SqliteAdapterOptionsFactory;

	readonly limits: DatabaseLimits = {
		maxQueryParameters: 32_766,
		maxIdentifierBytes: null,
	};
	override readonly package = {
		name: packageJson.name,
		version: packageJson.version,
	};

	constructor(
		options: SqliteAdapterOptions | SqliteAdapterOptionsFactory = {},
	) {
		super("sqlite");
		this.#options = options;
	}

	get config(): DatabaseConfig {
		return {
			support: {
				alterColumn: false,
				sharedRowLocks: false,
				serializedWrites: true,
				multipleAlterTables: false,
				boolean: false,
				autoIncrement: true,
			},
			dataTypes: {
				primary: "integer",
				integer: "integer",
				bigint: "integer",
				real: "real",
				boolean: "integer",
				json: "json",
				text: "text",
				timestamp: "timestamp",
				char: "text",
				varchar: "text",
			},
			defaults: {
				timestamp: {
					//* Match the ISO timestamps Lucid writes so text comparisons sort correctly.
					now: "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')",
				},
				boolean: {
					true: 1,
					false: 0,
				},
			},
			caseInsensitiveLikeOperator: "like",
		};
	}

	/** Opens the database and applies the connection pragmas. */
	async connect(env: EnvironmentVariables = {}): Promise<DatabaseConnection> {
		const options =
			typeof this.#options === "function"
				? await this.#options(env)
				: this.#options;
		const config = await normalizeSqliteConfig(options);

		try {
			const client = new Kysely<LucidDb>({
				dialect: new ImmediateSqliteDialect(config),
			});
			await sql`PRAGMA journal_mode = WAL`.execute(client);
			await sql`PRAGMA foreign_keys = ON`.execute(client);
			await sql`PRAGMA synchronous = NORMAL`.execute(client);
			await sql`PRAGMA cache_size = -2000`.execute(client);
			await sql`PRAGMA temp_store = MEMORY`.execute(client);

			return {
				client,
				destroy: () => client.destroy(),
			};
		} catch (error) {
			//* Kysely skips driver cleanup if onCreateConnection throws.
			config.database.close();
			throw error;
		}
	}

	/** Lists the on-disk file that the development server must keep private. */
	override async localFiles(env: EnvironmentVariables = {}): Promise<string[]> {
		const options =
			typeof this.#options === "function"
				? await this.#options(env)
				: this.#options;
		const database = options.database ?? DEFAULT_SQLITE_DATABASE;
		if (typeof database !== "string") return [];
		if (database === "" || database === ":memory:") return [];

		return [path.resolve(database)];
	}

	/** Maps SQLite extended result codes to managed query errors. */
	override classifyError(error: unknown): DatabaseErrorCode | undefined {
		if (!(error instanceof Error) || !("code" in error)) return;
		switch (error.code) {
			case "SQLITE_CONSTRAINT_UNIQUE":
			case "SQLITE_CONSTRAINT_PRIMARYKEY":
				return "unique-violation";
			case "SQLITE_CONSTRAINT_FOREIGNKEY":
				return "foreign-key-violation";
			case "SQLITE_FULL":
				return "storage-full";
			case "SQLITE_ERROR":
				if (error.message === "too many SQL variables") {
					return "parameter-limit";
				}
		}
	}

	/** Multiplies the allocated pages by their size. SQLite has no size limit of its own. */
	override async getStorageUsage(db: KyselyDb) {
		const { rows } = await sql<{ size: number }>`
			SELECT page_count * page_size AS size FROM pragma_page_count(), pragma_page_size()
		`.execute(db);
		return { usedBytes: rows[0]?.size ?? 0, limitBytes: null };
	}

	/** Aggregates a subquery as a JSON array using the dialect helper. */
	get jsonArrayFrom() {
		return jsonArrayFrom;
	}

	/** Formats column defaults for schema migrations. */
	formatDefaultValue(type: ColumnDataType, value: unknown): unknown {
		//* SQLite requires parentheses around expression defaults.
		if (type === "timestamp" && typeof value === "string") {
			return sql.raw(`(${value})`);
		}
		if (typeof value === "object" && value !== null) {
			return JSON.stringify(value);
		}
		return value;
	}

	/** Reads tables, constraints and indexes from SQLite pragmas. */
	inferSchema(client: KyselyDb) {
		return inferSchema(client);
	}

	/** Temporarily disables foreign keys so tables with circular references can be dropped. */
	async dropAllTables(connection: DatabaseConnection): Promise<void> {
		const { client } = connection;
		const schema = await this.inferSchema(client);

		await sql`PRAGMA foreign_keys = OFF`.execute(client);
		try {
			for (const table of schema) {
				await sql`DROP TABLE IF EXISTS ${sql.table(table.name)}`.execute(
					client,
				);
			}
		} finally {
			await sql`PRAGMA foreign_keys = ON`.execute(client);
		}
	}
}

/** Uses a local SQLite file. With no options, opens ./db.sqlite. Pass a database path or an environment callback for custom settings. */
export const sqlite = createDatabaseAdapterCreator(createSqliteAdapter, {
	adapter: "sqlite",
	resolve: () => new SqliteAdapter(),
}) as SqliteAdapterCreator;
