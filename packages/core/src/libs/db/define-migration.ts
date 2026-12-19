import type { ExternalMigration } from "./types.js";

/**
 * Defines an external migration that its migration file must default-export.
 * @remarks External migrations run after Lucid's own migrations. Don't modify Lucid's tables; your
 * tables may reference them.
 *
 * @example
 * export default defineMigration({
 * 	async up({ context }) {
 * 		await context.db.kysely.schema
 * 			.createTable("my_table")
 * 			.addColumn("id", context.config.db.getDataType("primary"), (col) =>
 * 				context.config.db.primaryKeyColumnBuilder(col),
 * 			)
 * 			.execute();
 * 	},
 * 	async down({ context }) {
 * 		await context.db.kysely.schema.dropTable("my_table").execute();
 * 	},
 * });
 */
const defineMigration = (migration: ExternalMigration): ExternalMigration =>
	migration;

export default defineMigration;
