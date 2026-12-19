import type { Client } from "@libsql/client/web";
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
import {
	LibsqlDialect,
	type LibsqlDialectConfig,
} from "./lib/kysely-libsql.js";
import type {
	LibsqlAdapterCreator,
	LibsqlAdapterOptionsFactory,
} from "./types.js";
import createLibsqlAdapter from "./utils/create-adapter.js";
import getDefaultLibsqlConfig from "./utils/get-default-config.js";
import inferSchema from "./utils/infer-schema.js";

/** libSQL connections backed by a supplied client or a remote server. */
export class LibsqlAdapter extends DatabaseAdapter {
	readonly #options:
		| LibsqlDialectConfig
		| LibsqlAdapterOptionsFactory
		| undefined;

	readonly limits: DatabaseLimits = {
		maxQueryParameters: 32_766,
		maxIdentifierBytes: null,
	};
	override readonly package = {
		name: packageJson.name,
		version: packageJson.version,
	};

	constructor(options?: LibsqlDialectConfig | LibsqlAdapterOptionsFactory) {
		super("libsql");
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

	/** Initializes the driver and enables foreign keys for supplied clients. */
	async connect(env: EnvironmentVariables = {}): Promise<DatabaseConnection> {
		const options =
			typeof this.#options === "function"
				? await this.#options(env)
				: (this.#options ?? getDefaultLibsqlConfig(env));
		const dialect = new LibsqlDialect(options);
		const database = dialect.client;
		const client = new Kysely<LucidDb>({
			dialect,
		});

		//* A supplied client may use a local connection. libSQL servers enforce foreign keys by default.
		if ("client" in options) {
			try {
				await sql`PRAGMA foreign_keys = ON`.execute(client);
			} catch (error) {
				await client.destroy();
				throw error;
			}
		} else {
			//* Initialize the driver without sending SQL. Kysely skips destroy on an unused driver,
			//* even when creating the libSQL client already opened a WebSocket.
			await client.connection().execute(async () => undefined);
		}

		return {
			client,
			native: database,
			destroy: () => client.destroy(),
		};
	}

	/** Reads the extended result code when the libSQL transport provides one. */
	override classifyError(error: unknown): DatabaseErrorCode | undefined {
		if (!(error instanceof Error) || !("code" in error)) return;
		const extended = "extendedCode" in error ? error.extendedCode : undefined;
		switch (extended ?? error.code) {
			case "SQLITE_CONSTRAINT_UNIQUE":
			case "SQLITE_CONSTRAINT_PRIMARYKEY":
				return "unique-violation";
			case "SQLITE_CONSTRAINT_FOREIGNKEY":
				return "foreign-key-violation";
			case "SQLITE_CONSTRAINT":
				// The HTTP protocol may omit the extended code.
				if (error.message.includes("UNIQUE constraint failed")) {
					return "unique-violation";
				}
				if (error.message.includes("FOREIGN KEY constraint failed")) {
					return "foreign-key-violation";
				}
				break;
			case "SQLITE_FULL":
				return "storage-full";
			case "SQLITE_ERROR":
				if (error.message.includes("too many SQL variables")) {
					return "parameter-limit";
				}
		}
	}

	/** Multiplies the allocated pages by their size. A server's size limit isn't visible to clients, so none is reported. */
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

	/** Drops the tables in one migration on the same libSQL connection. */
	async dropAllTables(connection: DatabaseConnection): Promise<void> {
		const database = connection.native as Client | undefined;
		if (!database) {
			throw new Error("LibSQL connection is missing its native client.");
		}
		const schema = await this.inferSchema(connection.client);

		if (schema.length === 0) return;

		// migrate disables foreign keys on the connection for the whole operation.
		const statements = schema.map(
			(table) =>
				sql`DROP TABLE IF EXISTS ${sql.table(table.name)}`.compile(
					connection.client,
				).sql,
		);
		await database.migrate(statements);
	}
}

/** Uses libSQL. With no options, reads LIBSQL_URL and optional LIBSQL_AUTH_TOKEN. Pass options or an environment callback to override them. */
export const libsql = createDatabaseAdapterCreator(createLibsqlAdapter, {
	adapter: "libsql",
	resolve: () => new LibsqlAdapter(),
}) as LibsqlAdapterCreator;
