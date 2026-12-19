import type { KyselyPlugin } from "kysely";
import type DatabaseAdapter from "../adapter-base.js";
import type { DatabaseConnection, KyselyDb } from "../types.js";
import { codecs } from "./codecs/index.js";
import executeBatch, { type BatchQueryFactory } from "./query/execute-batch.js";
import {
	executeManagedQuery,
	type ManagedExecution,
	ManagedQuery,
	ManagedRows,
	type QueryExecutionOptions,
	type QueryFactory,
} from "./query/executor.js";
import LucidDatabaseFunctions from "./query/expressions.js";
import QueryGuardPlugin from "./query/guard-plugin.js";
import { captureQueryTableName } from "./query/metadata.js";
import LucidQueryPlugin from "./query/plugin.js";
import type {
	ResolvedTableDefinition,
	TableDefinition,
} from "./table/definition.js";
import TableRegistry from "./table/registry.js";

export type LucidDatabaseOptions = {
	client: KyselyDb;
	getPoolStats?: DatabaseConnection["getPoolStats"];
	adapter: DatabaseAdapter;
} & (
	| { tables?: readonly TableDefinition[]; registry?: never }
	| {
			/** An existing registry to share, so clients for new connections skip resolving every table again. */
			registry: TableRegistry;
			tables?: never;
	  }
);

type QueryOptions = Omit<QueryExecutionOptions, "method">;

/**
 * Lucid's managed database client. Use `query()` for logged, formatted and
 * optionally validated Kysely queries, or `kysely` as the lower-level escape
 * hatch.
 */
export default class LucidDatabase {
	readonly adapter: DatabaseAdapter;
	readonly fn: LucidDatabaseFunctions;
	readonly kysely: KyselyDb;
	readonly getPoolStats?: DatabaseConnection["getPoolStats"];
	readonly tables: TableRegistry;

	private constructor(options: LucidDatabaseOptions, pluginsApplied = false) {
		this.adapter = options.adapter;
		this.getPoolStats = options.getPoolStats;
		this.tables =
			options.registry ?? new TableRegistry(options.adapter, options.tables);
		this.fn = new LucidDatabaseFunctions(options.adapter);
		this.kysely = pluginsApplied
			? options.client
			: options.client.withPlugin(
					new LucidQueryPlugin(options.adapter, this.tables),
				);
	}

	static create(options: LucidDatabaseOptions): LucidDatabase {
		return new LucidDatabase(options);
	}

	get isTransaction(): boolean {
		return this.kysely.isTransaction;
	}

	registerTable(definition: TableDefinition | ResolvedTableDefinition) {
		if ("resolve" in definition) this.tables.register(definition);
		else this.tables.registerResolved(definition);
		return this;
	}

	/** Decodes one row using only codecs registered for the specified table. */
	decodeTableRow<Row>(tableName: string, row: Row): Row {
		if (row === null || typeof row !== "object" || Array.isArray(row)) {
			return row;
		}
		const table = this.tables.resolve(tableName);
		if (!table) return row;
		const decoded = { ...(row as Record<string, unknown>) };

		for (const [columnName, column] of Object.entries(table.columns)) {
			if (!column.codec.decodes || !(columnName in decoded)) continue;
			decoded[columnName] = column.codec.decode(decoded[columnName], {
				adapter: this.adapter,
				columnType: column.dataType,
			});
		}

		return decoded as Row;
	}

	/** Decodes a table-row array, accepting either driver-native or serialized JSON. */
	decodeTableRows<Row>(tableName: string, rows: Row[] | string): Row[] {
		const decodedRows: unknown = codecs.json.decode(rows, {
			adapter: this.adapter,
		});
		if (!Array.isArray(decodedRows)) return [];
		return decodedRows.map((row: Row) => this.decodeTableRow(tableName, row));
	}

	/** Reuses the table registry and installs Lucid's codecs only on raw clients. */
	withKysely(client: KyselyDb): LucidDatabase {
		const managed = client
			.getExecutor()
			.plugins.some((plugin) => plugin instanceof LucidQueryPlugin);
		return new LucidDatabase(
			{
				client,
				adapter: this.adapter,
				registry: this.tables,
				getPoolStats: this.getPoolStats,
			},
			managed,
		);
	}

	/** Finds this client's query plugin of a class, such as `QueryWritePlugin`. */
	findPlugin<Plugin extends KyselyPlugin>(
		type: new (...args: never[]) => Plugin,
	): Plugin | undefined {
		return this.kysely
			.getExecutor()
			.plugins.find((plugin): plugin is Plugin => plugin instanceof type);
	}

	/** Adds a query plugin to a copy of this client. */
	withPlugin(plugin: KyselyPlugin): LucidDatabase {
		const db = this.withKysely(this.kysely.withPlugin(plugin));
		db.findPlugin(QueryGuardPlugin)?.guardCompiledQueries(db.kysely);
		return db;
	}

	/** Removes one query plugin from a copy of this client, keeping the others in order. */
	withoutPlugin(plugin: KyselyPlugin): LucidDatabase {
		const plugins = this.kysely.getExecutor().plugins;
		if (!plugins.includes(plugin)) return this;

		let client = this.kysely.withoutPlugins();
		for (const item of plugins) {
			if (item !== plugin) client = client.withPlugin(item);
		}
		this.findPlugin(QueryGuardPlugin)?.guardCompiledQueries(client);
		return this.withKysely(client);
	}

	/**
	 * Builds a managed Kysely query. Use `many()` or `first()` to read results,
	 * or `run()` to discard them.
	 *
	 * @example
	 * const result = await context.db
	 * 	.query("plugin.events.find", (db) =>
	 * 		db
	 * 			.$extendTables<{ plugin_events: EventRow }>()
	 * 			.selectFrom("plugin_events")
	 * 			.selectAll(),
	 * 	)
	 * 	.many({ schema: eventSchema });
	 */
	query<Output>(
		method: string,
		query: QueryFactory<Output>,
		options: QueryOptions = {},
	): ManagedQuery<Output> {
		return new ManagedQuery<Output>(() => {
			const execution = { method, tableName: options.tableName };
			return this.execute(() => {
				const statement = captureQueryTableName(query(this.kysely), (table) => {
					execution.tableName ??= table;
				});
				return statement.execute();
			}, execution);
		});
	}

	/**
	 * Builds one statement per group of independent items. Finish with `many()` to collect results or
	 * `run()` to discard them. Keep the builder pure, as it may run again with fewer items. Use the
	 * caller's transaction when all groups must succeed together.
	 *
	 * @example
	 * await context.db.batch("plugin.events.clear", ids, (db, batch) =>
	 * 	db
	 * 		.$extendTables<{ plugin_events: EventRow }>()
	 * 		.deleteFrom("plugin_events")
	 * 		.where("id", "in", batch),
	 * ).run();
	 */
	batch<Item, Output>(
		method: string,
		items: readonly Item[],
		build: BatchQueryFactory<Item, Output>,
		options: QueryOptions = {},
	): ManagedRows<Output> {
		return new ManagedRows<Output>((collect) => {
			const execution = { method, ...options };
			return this.execute(
				() =>
					executeBatch(this.kysely, items, build, {
						execution,
						collect,
						limit: this.adapter.limits.maxQueryParameters,
					}),
				execution,
			);
		});
	}

	/** Executes arbitrary repository work through the shared Lucid envelope. */
	execute<T>(
		execute: () => Promise<T>,
		options: QueryExecutionOptions,
	): Promise<ManagedExecution<T>> {
		return executeManagedQuery(
			execute,
			options,
			this.adapter,
			this.getPoolStats,
		);
	}
}

export const createLucidDatabase = (options: LucidDatabaseOptions) =>
	LucidDatabase.create(options);
