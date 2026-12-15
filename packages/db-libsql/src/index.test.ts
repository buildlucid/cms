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
