import { createClient } from "@libsql/client";
import { sql } from "kysely";
import { expect, test } from "vitest";
import { LibsqlAdapter } from "./index.js";

test("closes an unused remote client without contacting the server", async () => {
	const connection = await new LibsqlAdapter({
		url: "https://unused.invalid",
	}).connect();

	await connection.destroy();
	expect(connection.native).toMatchObject({ closed: true });
	await expect(sql`select 1`.execute(connection.client)).rejects.toThrow(
		"destroyed",
	);
});

test("leaves a supplied libSQL client open", async () => {
	const client = createClient({ url: ":memory:" });
	try {
		const connection = await new LibsqlAdapter({ client }).connect();
		await connection.destroy();
		expect(client.closed).toBe(false);
	} finally {
		client.close();
	}
});

test("classifies a write past the page limit as storage-full and reports the size it reached", async () => {
	const client = createClient({ url: ":memory:" });
	const adapter = new LibsqlAdapter({ client });
	const connection = await adapter.connect();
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
		client.close();
	}
});

test("classifies a server's full database, which arrives without an extended code", () => {
	const error = Object.assign(
		new Error("SQLITE_FULL: SQLite error: database or disk is full"),
		{ code: "SQLITE_FULL" },
	);
	expect(new LibsqlAdapter().classifyError(error)).toBe("storage-full");
});
