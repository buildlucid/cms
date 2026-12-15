import { isOperationNodeSource, sql } from "kysely";
import { expect, test } from "vitest";
import { PostgresAdapter } from "./index.js";

test("leaves JSON values for postgres.js to serialize once", () => {
	const value = { pending: { widget: { key: "screen" } } };

	expect(new PostgresAdapter().formatInsertValue("jsonb", value)).toBe(value);
});

test("keeps NOW() as an expression for timestamptz column defaults", () => {
	const value = new PostgresAdapter().formatDefaultValue(
		"timestamptz",
		"NOW()",
	);

	expect(isOperationNodeSource(value) && value.toOperationNode()).toEqual(
		sql.raw("NOW()").toOperationNode(),
	);
});

test("an unused Postgres client cannot connect after it is destroyed", async () => {
	const connection = await new PostgresAdapter({
		url: "postgres://localhost:1/unused",
	}).connect();

	await connection.destroy();
	await expect(sql`select 1`.execute(connection.client)).rejects.toMatchObject({
		code: "CONNECTION_ENDED",
	});
});
