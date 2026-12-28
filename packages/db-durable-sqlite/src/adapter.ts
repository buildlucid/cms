import { DatabaseAdapter } from "@lucidcms/core/extension";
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
	ADAPTER_KEY,
	DEFAULT_BINDING,
	DEFAULT_DATABASE,
	MAX_QUERY_PARAMETERS,
	PLATFORM_BINDING,
} from "./constants.js";
import DurableSqliteConnection from "./lib/connection.js";
import { DurableSqliteDialect } from "./lib/kysely-durable-sqlite.js";
import type {
	DurableSqliteAdapterOptions,
	DurableSqliteAdapterOptionsFactory,
	DurableSqliteDatabase,
} from "./types.js";
import createStorageLimitReader from "./utils/create-storage-limit-reader.js";
import getDatabase from "./utils/get-database.js";
import inferSchema from "./utils/infer-schema.js";
import textMatch from "./utils/text-match.js";

/** SQLite in a Cloudflare Durable Object, accessed through Kysely over RPC. */
export class DurableSqliteAdapter extends DatabaseAdapter {
	readonly #options:
		| DurableSqliteAdapterOptions
		| DurableSqliteAdapterOptionsFactory;

	readonly limits: DatabaseLimits = {
		maxQueryParameters: MAX_QUERY_PARAMETERS,
		maxIdentifierBytes: null,
	};
	override readonly package = {
		name: packageJson.name,
		version: packageJson.version,
	};

	constructor(
		options:
			| DurableSqliteAdapterOptions
			| DurableSqliteAdapterOptionsFactory = {},
	) {
		super(ADAPTER_KEY);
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
					now: "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')",
				},
				boolean: {
					true: 1,
					false: 0,
				},
			},
			migrationTransactionScope: "migration",
			remoteConnection: "deployed",
			caseInsensitiveLikeOperator: "like",
			textMatch,
		};
	}

	/** Opens a client for the named object, with options resolved from this invocation's env, and releases its RPC handle on shutdown. */
	async connect(env: EnvironmentVariables = {}): Promise<DatabaseConnection> {
		const {
			binding = DEFAULT_BINDING,
			name = DEFAULT_DATABASE,
			maxDatabaseBytes,
			locationHint,
			jurisdiction,
		} = typeof this.#options === "function"
			? await this.#options(env)
			: this.#options;
		const storageLimit = createStorageLimitReader(env, maxDatabaseBytes);
		const hosted = env[PLATFORM_BINDING] !== undefined;
		const database = await getDatabase(env, binding, name, {
			locationHint,
			jurisdiction,
		});
		const client = new Kysely<LucidDb>({
			dialect: new DurableSqliteDialect(
				() => new DurableSqliteConnection(database, storageLimit, hosted),
			),
		});
		return {
			client,
			native: database,
			destroy: async () => {
				try {
					await client.destroy();
				} finally {
					database[Symbol.dispose]?.();
				}
			},
		};
	}

	/** Cloudflare only accepts nested transactions through the storage API. */
	override async startSavepoint(db: KyselyDb) {
		const executor = db.getExecutor();
		const savepoint = await executor.provideConnection(async (connection) => {
			if (!(connection instanceof DurableSqliteConnection)) {
				throw new Error("Expected a Durable SQLite transaction.");
			}
			return connection.startSavepoint();
		});
		return {
			commit: () => executor.provideConnection(savepoint.commit),
			rollback: () => executor.provideConnection(savepoint.rollback),
		};
	}

	/** Reads the SQLite code from the RPC error message, which ends with the extended code when it differs. */
	override classifyError(error: unknown): DatabaseErrorCode | undefined {
		if (!(error instanceof Error)) return;
		// oxlint-disable-next-line lucid/comments -- Cloudflare reports full storage only via the message
		// Cloudflare's storage limit fails writes with "database or disk is full: SQLITE_FULL".
		if (error.message.endsWith(": SQLITE_FULL")) return "storage-full";
		if (
			error.message.endsWith("(extended: SQLITE_CONSTRAINT_UNIQUE)") ||
			error.message.endsWith("(extended: SQLITE_CONSTRAINT_PRIMARYKEY)")
		) {
			return "unique-violation";
		}
		if (error.message.endsWith("(extended: SQLITE_CONSTRAINT_FOREIGNKEY)")) {
			return "foreign-key-violation";
		}
	}

	/** Reports current usage against the lowest configured, hosting or Cloudflare limit. */
	override async getStorageUsage(db: KyselyDb) {
		return db.getExecutor().provideConnection(async (connection) => {
			if (!(connection instanceof DurableSqliteConnection)) {
				throw new Error("Expected a Durable SQLite connection.");
			}
			return connection.storageUsage();
		});
	}

	/** Records what changed on a hosted site, with the commit when in a transaction. */
	override async markContentChanged(db: KyselyDb, tags?: string[]) {
		await db.getExecutor().provideConnection(async (connection) => {
			if (!(connection instanceof DurableSqliteConnection)) {
				throw new Error("Expected a Durable SQLite connection.");
			}
			await connection.markContentChanged(tags);
		});
	}

	/** Aggregates a subquery as a JSON array using the dialect helper. */
	get jsonArrayFrom() {
		return jsonArrayFrom;
	}

	/** Formats column defaults for schema migrations. */
	formatDefaultValue(type: ColumnDataType, value: unknown): unknown {
		if (type === "timestamp" && typeof value === "string") {
			return sql.raw(`(${value})`);
		}
		if (typeof value === "object" && value !== null) {
			return JSON.stringify(value);
		}
		return value;
	}

	/** Reads the application schema, excluding Cloudflare's internal tables. */
	inferSchema(client: KyselyDb) {
		return inferSchema(client);
	}

	/** Resets storage through the object that owns the database. */
	async dropAllTables(connection: DatabaseConnection): Promise<void> {
		// oxlint-disable-next-line lucid/comments -- RPC proxies make `in` unreliable
		// RPC proxies resolve methods on access, so don't replace this typeof check with `in`.
		const database = connection.native as DurableSqliteDatabase | undefined;
		if (typeof database?.reset !== "function") {
			throw new Error("Durable SQLite connection is missing its database.");
		}
		await database.reset();
	}
}
