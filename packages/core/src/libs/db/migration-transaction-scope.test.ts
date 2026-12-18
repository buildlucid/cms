import { SqliteAdapter } from "@lucidcms/sqlite";
import { sql } from "kysely";
import { expect, test } from "vitest";
import createServiceContext from "../../utils/services/create-service-context.js";
import {
	afterCommit,
	afterRollback,
} from "../../utils/services/transactions/index.js";
import type { ServiceContext } from "../../utils/services/types.js";
import getTestConfig from "../../utils/test-helpers/get-test-config.js";
import { createTranslationStore } from "../i18n/index.js";
import type { DatabaseConfig, ExternalMigration, KyselyDb } from "./types.js";

const FIRST = "1788900000000-first";
const SECOND = "1788900000001-second";

/** SQLite with Kysely's transactional DDL turned on, so migrations run in transactions as on Postgres and Durable SQLite. */
class TransactionalSqlite extends SqliteAdapter {
	readonly #scope: DatabaseConfig["migrationTransactionScope"];

	constructor(scope: DatabaseConfig["migrationTransactionScope"]) {
		super({ database: ":memory:" });
		this.#scope = scope;
	}

	override get config(): DatabaseConfig {
		return { ...super.config, migrationTransactionScope: this.#scope };
	}

	override async connect() {
		const connection = await super.connect();
		//* SQLite supports it, though Kysely's SQLite adapter says it doesn't
		Object.defineProperty(
			connection.client.getExecutor().adapter,
			"supportsTransactionalDdl",
			{ value: true },
		);
		return connection;
	}
}

/** Migrates Lucid's own schema in the scope, and gives external migrations a service context. */
const setup = async (scope: DatabaseConfig["migrationTransactionScope"]) => {
	const adapter = new TransactionalSqlite(scope);
	const database = await adapter.connect();
	await adapter.migrateCoreToLatest(database);
	const context = createServiceContext({
		config: await getTestConfig().getConfig(),
		database,
		translationStore: createTranslationStore({
			defaultLocale: "en",
			bundles: {},
		}),
	});
	return { adapter, database, context };
};

const createTable = (context: ServiceContext, name: string) =>
	sql`CREATE TABLE ${sql.table(name)} (id integer)`.execute(context.db.kysely);

/** Records each callback, and fails the second migration after it creates its table. */
const failingRun = (ran: string[]): Record<string, ExternalMigration> => ({
	[FIRST]: {
		up: async ({ context }) => {
			await createTable(context, "first");
			await afterCommit(context, async () => {
				ran.push("first committed");
			});
		},
	},
	[SECOND]: {
		up: async ({ context }) => {
			await createTable(context, "second");
			afterRollback(context, async () => {
				ran.push("second rolled back");
			});
			throw new Error("Migration failed");
		},
	},
});

const tables = async (adapter: SqliteAdapter, client: KyselyDb) =>
	(await adapter.inferSchema(client))
		.map((table) => table.name)
		.filter((name) => name === "first" || name === "second");

test("with the migration scope, a failed run keeps the migrations before it and the next run resumes", async () => {
	const { adapter, database, context } = await setup("migration");
	try {
		const ran: string[] = [];
		adapter.registerExternalMigrations(failingRun(ran));
		await expect(
			adapter.migrateExternalToLatest(database, context),
		).rejects.toThrow("Migration failed");
		expect(ran).toEqual(["first committed", "second rolled back"]);
		expect(await tables(adapter, database.client)).toEqual(["first"]);
		const status = await adapter.getMigrationStatus(database.client);
		expect(status.pendingExternal).toEqual([SECOND]);

		adapter.registerExternalMigrations({
			[FIRST]: {
				up: async () => {
					throw new Error("ran twice");
				},
			},
			[SECOND]: { up: ({ context }) => createTable(context, "second") },
		});
		await adapter.migrateExternalToLatest(database, context);
		expect(await tables(adapter, database.client)).toEqual(["first", "second"]);
	} finally {
		await database.destroy();
	}
});

test("by default, a failed run rolls back every migration in it", async () => {
	const { adapter, database, context } = await setup(undefined);
	try {
		const ran: string[] = [];
		adapter.registerExternalMigrations(failingRun(ran));
		await expect(
			adapter.migrateExternalToLatest(database, context),
		).rejects.toThrow("Migration failed");
		expect(ran).toEqual(["second rolled back"]);
		expect(await tables(adapter, database.client)).toEqual([]);
		const status = await adapter.getMigrationStatus(database.client);
		expect(status.pendingExternal).toEqual([FIRST, SECOND]);
	} finally {
		await database.destroy();
	}
});
