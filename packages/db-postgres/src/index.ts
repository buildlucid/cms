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
import { PostgresJSDialect } from "kysely-postgres-js";
import { jsonArrayFrom } from "kysely/helpers/postgres";
import postgresClient from "postgres";
import packageJson from "../package.json" with { type: "json" };
import type {
	PostgresAdapterCreator,
	PostgresAdapterOptions,
	PostgresAdapterOptionsFactory,
} from "./types.js";
import createPostgresAdapter from "./utils/create-adapter.js";
import getDefaultPostgresConfig from "./utils/get-default-config.js";
import inferSchema from "./utils/infer-schema.js";

/** PostgreSQL connections and dialect settings for postgres.js. */
export class PostgresAdapter extends DatabaseAdapter {
	readonly #options:
		| PostgresAdapterOptions
		| PostgresAdapterOptionsFactory
		| undefined;

	readonly limits: DatabaseLimits = {
		// postgres.js rejects statements with 65,534 or more bound values.
		maxQueryParameters: 65_533,
		maxIdentifierBytes: 63,
	};
	override readonly package = {
		name: packageJson.name,
		version: packageJson.version,
	};

	constructor(
		options?: PostgresAdapterOptions | PostgresAdapterOptionsFactory,
	) {
		super("postgres");
		this.#options = options;
	}

	get config(): DatabaseConfig {
		return {
			support: {
				alterColumn: true,
				sharedRowLocks: true,
				serializedWrites: false,
				multipleAlterTables: true,
				autoIncrement: false,
				boolean: true,
			},
			dataTypes: {
				primary: "serial",
				integer: "integer",
				bigint: "bigint",
				real: "double precision",
				boolean: "boolean",
				json: "jsonb",
				text: "text",
				timestamp: "timestamptz",
				char: (length: number) => `char(${length})`,
				varchar: (length?: number) =>
					length ? `varchar(${length})` : "varchar",
			},
			defaults: {
				timestamp: {
					now: "NOW()",
				},
				boolean: {
					true: true,
					false: false,
				},
			},
			caseInsensitiveLikeOperator: "ilike",
		};
	}

	/** Creates a lazy connection pool with UTC sessions and bounded timeouts. */
	async connect(env: EnvironmentVariables = {}): Promise<DatabaseConnection> {
		const config =
			typeof this.#options === "function"
				? await this.#options(env)
				: (this.#options ?? getDefaultPostgresConfig(env));
		if (!config?.url) {
			throw new Error(
				'PostgresAdapter requires a "url" option. Example: { url: env.DATABASE_URL }',
			);
		}

		//* Leave explicit URL and PG environment settings to postgres.js, including zero.
		const params = new URLSearchParams(config.url.split("?", 2)[1]);
		const timeout = (
			key: "queue_timeout" | "connect_timeout" | "idle_timeout",
			seconds: number,
		) =>
			params.has(key) || process.env[`PG${key.toUpperCase()}`]
				? undefined
				: seconds;

		const {
			url,
			queue_timeout = timeout("queue_timeout", 5),
			connect_timeout = timeout("connect_timeout", 10),
			idle_timeout = timeout("idle_timeout", 60),
			...postgresOptions
		} = config;
		const pool = postgresClient(url, {
			queue_timeout,
			connect_timeout,
			idle_timeout,
			//* Skip the array type lookup on each connection to avoid a round trip per Hyperdrive request.
			fetch_types: false,
			//* 64-bit integers, such as byte sizes and counts, are read as numbers, which stay exact to 8 PiB
			types: {
				bigint: {
					to: 20,
					from: [20],
					serialize: (value: number) => String(value),
					parse: (value: string) => Number(value),
				},
			},
			...postgresOptions,
			//* sent on connect, so every pooled connection uses UTC
			connection: { ...postgresOptions.connection, TimeZone: "UTC" },
			onnotice: () => {},
		});
		const client = new Kysely<LucidDb>({
			dialect: new PostgresJSDialect({ postgres: pool }),
		});

		return {
			client,
			getPoolStats: () => {
				const { connections, idle, waiting } = pool.stats;
				return { active: connections - idle, idle, waiting };
			},
			destroy: async () => {
				//* Kysely skips unused drivers. End the pool first to bound the wait for outstanding leases.
				await pool.end({ timeout: 5 });
				await client.destroy();
			},
		};
	}

	/** Maps SQLSTATE and postgres.js driver codes to managed query errors. */
	override classifyError(error: unknown): DatabaseErrorCode | undefined {
		if (!(error instanceof Error) || !("code" in error)) return;
		switch (error.code) {
			case "23505":
				return "unique-violation";
			case "23503":
				return "foreign-key-violation";
			case "40P01":
				return "deadlock";
			case "40001":
				return "serialization-failure";
			case "53100":
				return "storage-full";
			case "CONNECT_TIMEOUT":
			case "QUEUE_TIMEOUT":
				return "connection-timeout";
			case "MAX_PARAMETERS_EXCEEDED":
				return "parameter-limit";
		}
	}

	/** Reads the current database's size. PostgreSQL has no size limit of its own. */
	override async getStorageUsage(db: KyselyDb) {
		//* The adapter reads 64-bit integers as numbers, unless the project overrides `types`
		const { rows } = await sql<{ size: number | string }>`
			SELECT pg_database_size(current_database()) AS size
		`.execute(db);
		return { usedBytes: Number(rows[0]?.size ?? 0), limitBytes: null };
	}

	/** Aggregates a subquery as a JSON array using the dialect helper. */
	get jsonArrayFrom() {
		return jsonArrayFrom;
	}

	/** Leaves JSON serialization to postgres.js. */
	override formatInsertValue<T>(type: ColumnDataType, value: unknown): T {
		if (type === "json" || type === "jsonb") return value as T;
		return super.formatInsertValue<T>(type, value);
	}

	/** Formats column defaults for schema migrations. */
	formatDefaultValue(type: ColumnDataType, value: unknown): unknown {
		if (type === "text" && typeof value === "string") {
			return sql.raw(`'${value}'`);
		}
		// Core migrations pass the generic type, while collection columns pass the column's own `timestamptz`.
		if (
			(type === "timestamp" || type === "timestamptz") &&
			typeof value === "string"
		) {
			const normalizedValue = value.trim();
			if (normalizedValue.length === 0) return null;
			if (/^(now\(\)|current_timestamp(?:\(\d+\))?)$/i.test(normalizedValue)) {
				return sql.raw(normalizedValue);
			}
			return value;
		}

		if (
			(type === "json" || type === "jsonb") &&
			typeof value === "object" &&
			value !== null
		) {
			return sql.raw(`'${JSON.stringify(value)}'`);
		}

		return type === "boolean" ? Boolean(value) : value;
	}

	/** Reads Lucid tables, constraints and indexes from the public schema. */
	inferSchema(client: KyselyDb) {
		return inferSchema(client);
	}

	/** Drops all tables in the public schema, including their dependent objects. */
	async dropAllTables(connection: DatabaseConnection): Promise<void> {
		const { client } = connection;
		const tables = await sql<{ tablename: string }>`
			SELECT tablename
			FROM pg_tables
			WHERE schemaname = 'public'
		`.execute(client);

		for (const table of tables.rows) {
			await sql`DROP TABLE IF EXISTS ${sql.table(table.tablename)} CASCADE`.execute(
				client,
			);
		}
	}
}

/** Uses PostgreSQL. With no options, reads DATABASE_URL. Pass connection options or an environment callback to override it. */
export const postgres = createDatabaseAdapterCreator(createPostgresAdapter, {
	adapter: "postgres",
	resolve: () => new PostgresAdapter(),
}) as PostgresAdapterCreator;
