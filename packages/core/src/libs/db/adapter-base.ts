import { randomUUID } from "node:crypto";
import {
	type ColumnDataType,
	type ColumnDefinitionBuilder,
	type SelectQueryBuilder,
	sql,
} from "kysely";
import type { jsonArrayFrom } from "kysely/helpers/sqlite";
import {
	type Migration,
	type MigrationResultSet,
	type Migrator,
} from "kysely/migration";
import constants from "../../constants/constants.js";
import { LucidError } from "../../utils/errors/index.js";
import type { ServiceContext } from "../../utils/services/types.js";
import { translate } from "../i18n/index.js";
import logger from "../logger/index.js";
import type { PackageInfo } from "../package-updates/types.js";
import type { EnvironmentVariables } from "../runtime/types.js";
import LucidMigrator from "./lucid-migrator.js";
import Migration00000001 from "./migrations/00000001-locales.js";
import Migration00000002 from "./migrations/00000002-options.js";
import Migration00000003 from "./migrations/00000003-users-and-permissions.js";
import Migration00000004 from "./migrations/00000004-jobs.js";
import Migration00000005 from "./migrations/00000005-emails.js";
import Migration00000006 from "./migrations/00000006-media.js";
import Migration00000007 from "./migrations/00000007-collections.js";
import Migration00000008 from "./migrations/00000008-integrations.js";
import Migration00000009 from "./migrations/00000009-share-links.js";
import Migration00000010 from "./migrations/00000010-notifications.js";
import Migration00000011 from "./migrations/00000011-lucid-remote-connections.js";
import Migration00000012 from "./migrations/00000012-ai-generations.js";
import Migration00000013 from "./migrations/00000013-preview-sessions.js";
import Migration00000014 from "./migrations/00000014-agent.js";
import type {
	DatabaseConfig,
	DatabaseConnection,
	DatabaseErrorCode,
	DatabaseLimits,
	DatabaseMigrationStatus,
	DatabaseStorageUsage,
	ExternalMigration,
	InferredTable,
	KyselyDb,
} from "./types.js";

type ColumnDefaults = DatabaseConfig["defaults"];

/** Provides the dialect, connection lifecycle and migrations for a Lucid database. */
export default abstract class DatabaseAdapter {
	adapter: string;
	/** Published package metadata for update checks. */
	readonly package?: PackageInfo;
	/** Limits used when building statements and naming tables and indexes. */
	abstract readonly limits: DatabaseLimits;

	private externalMigrations: Record<string, ExternalMigration> = {};
	private knownExternalMigrations: string[] = [];

	constructor(adapter: string) {
		this.adapter = adapter;
	}

	/** Dialect capabilities, column types and default values. */
	abstract get config(): DatabaseConfig;

	/** Checks a capability without coupling callers to a particular dialect. */
	supports(key: keyof DatabaseConfig["support"]) {
		return this.config.support[key];
	}

	// ----------------------------------------
	// connections and transactions

	/** Opens a connection for the current runtime environment. */
	abstract connect(
		env?: EnvironmentVariables,
	): DatabaseConnection | Promise<DatabaseConnection>;

	/** Lists absolute database paths the dev server must block along with their sidecars. */
	async localFiles(_env?: EnvironmentVariables): Promise<string[]> {
		return [];
	}

	/** Opens a nested transaction on the parent's connection. */
	async startSavepoint(db: KyselyDb) {
		const name = sql.id(`lucid_${randomUUID().replaceAll("-", "")}`);
		await sql`savepoint ${name}`.execute(db);
		return {
			commit: async () => {
				await sql`release savepoint ${name}`.execute(db);
			},
			rollback: async () => {
				await sql`rollback to savepoint ${name}`.execute(db);
				await sql`release savepoint ${name}`.execute(db);
			},
		};
	}

	/** Locks the selected rows until commit. Shared locks fall back to exclusive ones, and serialized writes need neither. */
	lockRows<DB, Table extends keyof DB, Row>(
		query: SelectQueryBuilder<DB, Table, Row>,
		mode: "shared" | "exclusive",
	): SelectQueryBuilder<DB, Table, Row> {
		if (this.supports("serializedWrites")) return query;
		if (mode === "shared" && this.supports("sharedRowLocks")) {
			return query.forShare();
		}
		return query.forUpdate();
	}

	// ----------------------------------------
	// queries and values

	/** Maps known driver errors to Lucid codes. Leave unknown failures unclassified. */
	classifyError?(error: unknown): DatabaseErrorCode | undefined;

	/** Reads how much storage the database uses, with the platform's hard limit when it has one. */
	getStorageUsage?(db: KyselyDb): Promise<DatabaseStorageUsage>;

	/** Aggregates the rows of a subquery into a JSON array. */
	abstract get jsonArrayFrom(): typeof jsonArrayFrom;

	/** Encodes booleans and JSON for drivers that expect scalar parameters. */
	formatInsertValue<T>(type: ColumnDataType, value: unknown): T {
		if (value == null) return value as T;
		if (
			(type === "integer" || type === "boolean") &&
			typeof value === "boolean" &&
			!this.supports("boolean")
		) {
			return Number(value) as T;
		}
		if (type === "jsonb" || type === "json") {
			return JSON.stringify(value) as T;
		}
		return value as T;
	}

	/** Decodes one JSON layer so nested strings keep their original values. */
	formatResultValue<T>(type: ColumnDataType, value: unknown): T {
		if ((type === "jsonb" || type === "json") && typeof value === "string") {
			return JSON.parse(value) as T;
		}
		return value as T;
	}

	// ----------------------------------------
	// schema

	/** Resolves a logical column type and any arguments supplied by its definition. */
	getDataType(
		type: keyof DatabaseConfig["dataTypes"],
		...args: unknown[]
	): ColumnDataType {
		const dataType = this.config.dataTypes[type];
		if (typeof dataType !== "function") return dataType;

		// Column definitions store the arguments separately from the type that selects the factory.
		return (dataType as (...args: unknown[]) => ColumnDataType)(...args);
	}

	/** Reads all defaults for a column type or one named default. */
	getDefault<
		T extends keyof ColumnDefaults,
		K extends keyof ColumnDefaults[T] | undefined = undefined,
	>(
		type: T,
		key?: K,
	): K extends keyof ColumnDefaults[T]
		? ColumnDefaults[T][K]
		: ColumnDefaults[T];
	getDefault<T extends keyof ColumnDefaults>(
		type: T,
		key?: keyof ColumnDefaults[T],
	) {
		const defaults = this.config.defaults[type];
		return key === undefined ? defaults : defaults[key];
	}

	/** Formats a value for a column's DEFAULT clause. */
	abstract formatDefaultValue(type: ColumnDataType, value: unknown): unknown;

	/** Adds auto increment when the primary key type requires it. */
	primaryKeyColumnBuilder(col: ColumnDefinitionBuilder) {
		return this.supports("autoIncrement")
			? col.primaryKey().autoIncrement()
			: col.primaryKey();
	}

	/** Reads the schema visible to the supplied connection or transaction. */
	abstract inferSchema(db: KyselyDb): Promise<InferredTable[]>;

	/** Clears the database for a fresh migration. */
	abstract dropAllTables(connection: DatabaseConnection): Promise<void>;

	// ----------------------------------------
	// migrations

	/** Core migrations that predate the earliest supported rollback target. */
	readonly protectedMigrations = [
		"00000001-locales",
		"00000002-options",
		"00000003-users-and-permissions",
		"00000004-jobs",
		"00000005-emails",
		"00000006-media",
		"00000007-collections",
		"00000008-integrations",
		"00000009-share-link",
		"00000010-notifications",
		"00000011-lucid-remote-connections",
		"00000012-ai-generations",
		"00000013-preview-sessions",
		"00000014-agent",
	];

	/** Replaces the set of plugin and project migrations. */
	registerExternalMigrations(migrations: Record<string, ExternalMigration>) {
		for (const name of Object.keys(migrations)) {
			if (!constants.db.externalMigrationKeyRegex.test(name)) {
				throw new LucidError({
					message: `External migration "${name}" must start with a 13 digit timestamp, eg. "1751400000000-example".`,
				});
			}
		}
		this.externalMigrations = migrations;
	}

	/** Registers migration names for status checks without loading their handlers. */
	registerKnownExternalMigrations(names: string[]) {
		this.knownExternalMigrations = names;
	}

	/** Separates pending core and external migrations from missing and retired ones. */
	async getMigrationStatus(db: KyselyDb): Promise<DatabaseMigrationStatus> {
		const core = Object.keys(this.coreMigrations).sort();
		const external = [
			...new Set([
				...Object.keys(this.externalMigrations),
				...this.knownExternalMigrations,
			]),
		].sort();
		const registered = [...core, ...external].sort();
		let executed: string[] = [];

		try {
			const executedMigrations = await sql<{ name: string }>`
				SELECT name FROM ${sql.table(constants.db.migrationTable)} ORDER BY ${sql.ref("timestamp")}, name
			`.execute(db);
			executed = executedMigrations.rows.map((row) => row.name);
		} catch {
			// The migration table does not exist before the first migration.
		}

		const executedNames = new Set(executed);
		const registeredNames = new Set(registered);
		const unregistered = executed.filter((name) => !registeredNames.has(name));
		return {
			registered,
			executed,
			pendingCore: core.filter((name) => !executedNames.has(name)),
			pendingExternal: external.filter((name) => !executedNames.has(name)),
			missing: unregistered.filter(
				(name) => !constants.db.externalMigrationKeyRegex.test(name),
			),
			retired: unregistered.filter((name) =>
				constants.db.externalMigrationKeyRegex.test(name),
			),
		};
	}

	/** Runs pending core migrations before any project or plugin migrations. */
	async migrateCoreToLatest(connection: DatabaseConnection) {
		const status = await this.getMigrationStatus(connection.client);
		this.assertMigrationHistory(status);
		const targetMigration = status.pendingCore.at(-1);
		if (!targetMigration) return;

		const migrator = await this.createMigrator(connection);
		if (this.config.migrationTransactionScope === "migration") {
			//* Lucid's migrations sort first, so these steps run only Lucid's. If a concurrent run finished them, a step that
			//* reaches a project migration fails without a service context instead of running it early
			await this.migrateEach(migrator, status.pendingCore.length);
			return;
		}
		this.handleMigrationResult(await migrator.migrateTo(targetMigration));
	}

	/** Runs pending plugin and project migrations after Lucid schema setup. */
	async migrateExternalToLatest(
		connection: DatabaseConnection,
		context: ServiceContext,
	) {
		const status = await this.getMigrationStatus(connection.client);
		this.assertMigrationHistory(status);
		if (status.pendingCore.length > 0) {
			throw new LucidError({
				message:
					"External migrations cannot run while Lucid schema migrations are pending.",
			});
		}
		if (status.pendingExternal.length === 0) return;

		const migrator = await this.createMigrator(connection, context);
		if (this.config.migrationTransactionScope === "migration") {
			await this.migrateEach(migrator);
			return;
		}
		this.handleMigrationResult(await migrator.migrateToLatest());
	}

	/** Keeps retired migrations in the history so reinstalling a plugin does not rerun them. */
	async createMigrator(
		connection: DatabaseConnection,
		context?: ServiceContext,
	): Promise<Migrator> {
		const status = await this.getMigrationStatus(connection.client);
		const migrations = this.coreMigrations;
		for (const name of status.retired) {
			migrations[name] = { up: async () => {} };
		}
		return new LucidMigrator(
			connection,
			migrations,
			this.externalMigrations,
			context,
		);
	}

	/**
	 * Runs pending migrations one Kysely call at a time, so each commits with its history row in its own transaction. Each
	 * `migrateUp` picks the next pending migration under the migration lock, so a concurrent run never makes it migrate down.
	 */
	private async migrateEach(migrator: Migrator, steps = Infinity) {
		for (let step = 0; step < steps; step++) {
			const result = await migrator.migrateUp();
			this.handleMigrationResult(result);
			if (!result.results?.length) return;
		}
	}

	/** Checks for missing core migrations even when no new migrations are pending. */
	private assertMigrationHistory(status: DatabaseMigrationStatus) {
		if (status.missing.length === 0) return;

		throw new LucidError({
			message: `Previously executed Lucid migrations are no longer registered: ${status.missing.join(", ")}. Check the installed @lucidcms/core version matches the database.`,
		});
	}

	/** Logs each migration and reports the original failure to the caller. */
	private handleMigrationResult({ error, results }: MigrationResultSet) {
		if (results) {
			for (const result of results) {
				if (result.status === "Success") {
					logger.debug({
						message: `"${result.migrationName}" was executed successfully`,
						scope: constants.logScopes.migrations,
					});
				} else if (result.status === "Error") {
					logger.error({
						message: `failed to execute migration "${result.migrationName}"`,
						scope: constants.logScopes.migrations,
					});
				}
			}
		}

		if (error) {
			const errorData =
				typeof error === "object" &&
				error !== null &&
				"errors" in error &&
				typeof error.errors === "object" &&
				error.errors !== null
					? (error.errors as Record<string, unknown>)
					: undefined;

			if (
				error instanceof Error &&
				error.message.includes("previously executed migration") &&
				error.message.includes("is missing")
			) {
				throw new LucidError({
					message: `${error.message}. A Lucid migration that has already run is no longer registered - check the installed @lucidcms/core version matches the database.`,
					data: errorData,
				});
			}

			throw new LucidError({
				message:
					error instanceof Error
						? error.message
						: translate("server:core.database.migrations.failed"),
				data: errorData,
			});
		}
	}

	/** Core migration definitions keyed in their fixed execution order. */
	private get coreMigrations(): Record<string, Migration> {
		return {
			"00000001-locales": Migration00000001(this),
			"00000002-options": Migration00000002(this),
			"00000003-users-and-permissions": Migration00000003(this),
			"00000004-jobs": Migration00000004(this),
			"00000005-emails": Migration00000005(this),
			"00000006-media": Migration00000006(this),
			"00000007-collections": Migration00000007(this),
			"00000008-integrations": Migration00000008(this),
			"00000009-share-link": Migration00000009(this),
			"00000010-notifications": Migration00000010(this),
			"00000011-lucid-remote-connections": Migration00000011(this),
			"00000012-ai-generations": Migration00000012(this),
			"00000013-preview-sessions": Migration00000013(this),
			"00000014-agent": Migration00000014(this),
		};
	}
}
