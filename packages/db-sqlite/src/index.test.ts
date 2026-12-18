import path from "node:path";
import Database from "better-sqlite3";
import { sql } from "kysely";
import { expect, test } from "vitest";
import { SqliteAdapter } from "./index.js";

test("lists the database file as SQLite opens it, from the working directory", async () => {
	expect(await new SqliteAdapter().localFiles()).toEqual([
		path.resolve("db.sqlite"),
	]);
	expect(
		await new SqliteAdapter((env) => ({
			database: String(env.DATABASE_FILE),
		})).localFiles({ DATABASE_FILE: "data/cms.sqlite3" }),
	).toEqual([path.resolve("data/cms.sqlite3")]);
});

test("lists no files for in-memory and temporary databases", async () => {
	expect(
		await new SqliteAdapter({ database: ":memory:" }).localFiles(),
	).toEqual([]);
	expect(await new SqliteAdapter({ database: "" }).localFiles()).toEqual([]);
});

test("a supplied handle stays open and can serve one connection at a time", async () => {
	const database = new Database(":memory:");
	try {
		const adapter = new SqliteAdapter({ database });
		const first = await adapter.connect();
		try {
			await expect(new SqliteAdapter({ database }).connect()).rejects.toThrow(
				"already in use",
			);
			await sql`select 1`.execute(first.client);
		} finally {
			await first.destroy();
		}

		const second = await adapter.connect();
		await second.destroy();
		expect(database.open).toBe(true);
	} finally {
		database.close();
	}
});

test("returns a supplied SQLite handle without handing over an open transaction", async () => {
	const database = new Database(":memory:");
	const adapter = new SqliteAdapter({ database });
	try {
		database.exec("begin");
		await expect(adapter.connect()).rejects.toThrow("open SQLite transaction");
		expect(database.inTransaction).toBe(true);
		database.exec("rollback");

		const first = await adapter.connect();
		const abandoned = await first.client.startTransaction().execute();
		await first.destroy();
		expect(database.inTransaction).toBe(false);

		const second = await adapter.connect();
		try {
			await expect(sql`select 1`.execute(abandoned)).rejects.toThrow("closed");
			await sql`select 1`.execute(second.client);
		} finally {
			await second.destroy();
		}
	} finally {
		database.close();
	}
});

test("failed initialization releases supplied handles and closes factory handles", async () => {
	const database = new Database(":memory:");
	const onCreateConnection = async () => {
		throw new Error("Initialization failed");
	};
	try {
		const supplied = new SqliteAdapter({ database, onCreateConnection });
		await expect(supplied.connect()).rejects.toThrow("Initialization failed");
		expect(database.open).toBe(true);

		const owned = new SqliteAdapter({
			database: async () => database,
			onCreateConnection,
		});
		await expect(owned.connect()).rejects.toThrow("Initialization failed");
		expect(database.open).toBe(false);
	} finally {
		if (database.open) database.close();
	}
});

test("classifies a write past the page limit as storage-full and reports the size it reached", async () => {
	const connection = await new SqliteAdapter({
		database: ":memory:",
	}).connect();
	const adapter = new SqliteAdapter();
	try {
		await sql`create table filler (value text)`.execute(connection.client);
		const { rows } = await sql<{
			page_count: number;
		}>`PRAGMA page_count`.execute(connection.client);
		const pages = rows[0]?.page_count ?? 0;
		await sql
			.raw(`PRAGMA max_page_count = ${pages}`)
			.execute(connection.client);

		const error = await sql`insert into filler values (${"x".repeat(100_000)})`
			.execute(connection.client)
			.catch((error: unknown) => error);
		expect(adapter.classifyError(error)).toBe("storage-full");
		expect(await adapter.getStorageUsage(connection.client)).toEqual({
			usedBytes: pages * 4096,
			limitBytes: null,
		});
	} finally {
		await connection.destroy();
	}
});
