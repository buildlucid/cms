import {
	type Migration,
	type MigrationResultSet,
	Migrator,
} from "kysely/migration";
import constants from "../../constants/constants.js";
import { LucidError } from "../../utils/errors/index.js";
import { TransactionScope } from "../../utils/services/transactions/scope.js";
import type { ServiceContext } from "../../utils/services/types.js";
import createToolkit from "../toolkit/create-toolkit.js";
import type {
	DatabaseConnection,
	ExternalMigration,
	KyselyDb,
} from "./types.js";
import UnknownCommitError from "./unknown-commit-error.js";

/** Runs migration callbacks once Kysely has released its connection. */
export default class LucidMigrator extends Migrator {
	private shared?: TransactionScope;
	private readonly individual: {
		scope: TransactionScope;
		committed: boolean;
	}[] = [];

	constructor(
		connection: DatabaseConnection,
		migrations: Record<string, Migration>,
		external: Record<string, ExternalMigration>,
		private readonly context?: ServiceContext,
	) {
		super({
			db: connection.client,
			provider: { getMigrations: async () => migrations },
			migrationTableName: constants.db.migrationTable,
			migrationLockTableName: constants.db.migrationLockTable,
			allowUnorderedMigrations: true,
		});

		for (const [name, migration] of Object.entries(external)) {
			const down = migration.down;
			migrations[name] = {
				up: (db) => this.runExternal(db, name, migration.up),
				down: down ? (db) => this.runExternal(db, name, down) : undefined,
			};
		}
	}

	private async runExternal(
		db: KyselyDb,
		name: string,
		handler: ExternalMigration["up"],
	) {
		const context = this.context;
		if (!context) {
			throw new LucidError({
				message: `A service context is required to execute external migration "${name}".`,
			});
		}

		const createScope = (client: KyselyDb) =>
			new TransactionScope(context, context.db.withKysely(client));
		const run = async (scope: TransactionScope) => {
			await handler({
				context: scope.context,
				toolkit: createToolkit(scope.context),
			});
			scope.assertAvailable();
		};

		// oxlint-disable-next-line lucid/comments -- transaction scope differs by dialect and migration scope setting
		// Dialects with transactional DDL run it in the migrator's transaction, which spans the run or, with the adapter's
		// `migration` transaction scope, this migration alone. Scopes settle after each migrator call.
		if (db.isTransaction) {
			this.shared ??= createScope(db);
			return run(this.shared);
		}

		const completed = await db.transaction().execute(async (client) => {
			const entry = { scope: createScope(client), committed: false };
			this.individual.push(entry);
			await run(entry.scope);
			return entry;
		});
		completed.committed = true;
	}

	private async finish(operation: Promise<MigrationResultSet>) {
		const result = await operation;
		const shared = this.shared;
		this.shared = undefined;
		if (shared) {
			await shared.settle(
				result.error instanceof UnknownCommitError
					? "unknown"
					: result.error
						? "rolledBack"
						: "committed",
			);
		}
		for (const { scope, committed } of this.individual.splice(0)) {
			await scope.settle(committed ? "committed" : "rolledBack");
		}
		return result;
	}

	override migrateToLatest(...args: Parameters<Migrator["migrateToLatest"]>) {
		return this.finish(super.migrateToLatest(...args));
	}
	override migrateTo(...args: Parameters<Migrator["migrateTo"]>) {
		return this.finish(super.migrateTo(...args));
	}
	override migrateUp(...args: Parameters<Migrator["migrateUp"]>) {
		return this.finish(super.migrateUp(...args));
	}
	override migrateDown(...args: Parameters<Migrator["migrateDown"]>) {
		return this.finish(super.migrateDown(...args));
	}
}
