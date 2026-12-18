import { SqliteAdapter } from "@lucidcms/sqlite";
import { afterAll, beforeAll, expect, test } from "vitest";
import type DatabaseAdapter from "../../../libs/db/adapter-base.js";
import type { DatabaseConnection } from "../../../libs/db/types.js";
import databaseCheck from "./database.js";

let connection: DatabaseConnection;

beforeAll(async () => {
	connection = await new SqliteAdapter({ database: ":memory:" }).connect();
});
afterAll(() => connection.destroy());

/** Runs the check with only what it reads: the adapter's hook, a live client and the translator. */
const check = async (getStorageUsage?: DatabaseAdapter["getStorageUsage"]) => {
	const context = {
		config: { db: { adapter: "sqlite", getStorageUsage } },
		db: { kysely: connection.client },
		translate: (key: string, options?: { data?: object }) =>
			`${key} ${JSON.stringify(options?.data)}`,
	} as never;
	const result = await databaseCheck(context);
	return result.data?.steps;
};

test("adds no storage step without a hook, a known limit or a working hook", async () => {
	const query = { name: "query", error: null };
	expect(await check()).toEqual([query]);
	expect(
		await check(async () => ({ usedBytes: 9_000, limitBytes: null })),
	).toEqual([query]);
	expect(
		await check(async () => {
			throw new Error("Size unavailable");
		}),
	).toEqual([query]);
});

test("fails the storage step once the database uses 90% of its limit", async () => {
	expect(
		await check(async () => ({
			usedBytes: 8_900_000_000,
			limitBytes: 10_000_000_000,
		})),
	).toContainEqual({ name: "storage", error: null });

	const steps = await check(async () => ({
		usedBytes: 9_000_000_000,
		limitBytes: 10_000_000_000,
	}));
	expect(steps).toContainEqual({
		name: "storage",
		error: `server:core.diagnostics.checks.database.storage ${JSON.stringify({
			used: "9.0 GB",
			limit: "10 GB",
			percent: 90,
		})}`,
	});
});
