import { expect, test } from "vitest";
import createServiceContext from "../../utils/services/create-service-context.js";
import {
	afterCommit,
	afterRollback,
} from "../../utils/services/transactions/index.js";
import getTestConfig from "../../utils/test-helpers/get-test-config.js";
import { createTranslationStore } from "../i18n/index.js";

test("each SQLite migration settles its work after releasing the connection", async () => {
	const fixture = getTestConfig();
	try {
		await fixture.migrate();
		const config = await fixture.getConfig();
		const database = await fixture.getDatabase();
		const context = createServiceContext({
			config,
			database,
			translationStore: createTranslationStore({
				defaultLocale: "en",
				bundles: {},
			}),
		});
		const ran: string[] = [];
		config.db.registerExternalMigrations({
			"1788900000000-first": {
				up: async ({ context }) => {
					await context.db.kysely
						.insertInto("lucid_collections")
						.values({ key: "first" })
						.execute();
					await afterCommit(context, async (committed) => {
						const row = await committed.db.kysely
							.selectFrom("lucid_collections")
							.select("key")
							.where("key", "=", "first")
							.executeTakeFirstOrThrow();
						ran.push(row.key);
					});
				},
			},
			"1788900000001-second": {
				up: async ({ context }) => {
					afterRollback(context, async () => {
						ran.push("undone");
					});
					await afterCommit(context, async () => {
						ran.push("discarded");
					});
					throw new Error("Migration failed");
				},
			},
		});
		await expect(
			config.db.migrateExternalToLatest(database, context),
		).rejects.toThrow("Migration failed");
		expect(ran).toEqual(["first", "undone"]);
	} finally {
		await fixture.destroy();
	}
});
