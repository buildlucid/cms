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

test("uses an exclusive lock when the adapter cannot take a shared lock", async () => {
	class ExclusiveAdapter extends PostgresAdapter {
		override get config() {
			const config = super.config;
			config.support.sharedRowLocks = false;
			return config;
		}
	}
	const adapter = new PostgresAdapter({ url: "postgres://localhost:1/unused" });
	const connection = await adapter.connect();
	try {
		const query = connection.client.selectFrom("lucid_users").select("id");
		expect(adapter.lockRows(query, "shared").compile().sql).toMatch(
			/for share$/,
		);
		expect(adapter.lockRows(query, "exclusive").compile().sql).toMatch(
			/for update$/,
		);
		expect(
			new ExclusiveAdapter().lockRows(query, "shared").compile().sql,
		).toMatch(/for update$/);
	} finally {
		await connection.destroy();
	}
});

test("classifies transaction failures and a full disk, and leaves an unknown outcome unclassified", () => {
	const adapter = new PostgresAdapter();
	const classify = (code: string) =>
		adapter.classifyError(Object.assign(new Error(), { code }));
	expect(classify("40P01")).toBe("deadlock");
	expect(classify("40001")).toBe("serialization-failure");
	expect(classify("QUEUE_TIMEOUT")).toBe("connection-timeout");
	expect(classify("53100")).toBe("storage-full");
	expect(classify("CONNECTION_CLOSED")).toBeUndefined();
});

const postgresUrl = process.env.LUCID_TEST_POSTGRES_URL;

test.runIf(postgresUrl)(
	"reports pool pressure and recovers after a wait times out",
	async () => {
		if (!postgresUrl) throw new Error("Missing test database URL");
		const connection = await new PostgresAdapter({
			url: postgresUrl,
			max: 1,
			queue_timeout: 0.5,
		}).connect();
		try {
			const tx = await connection.client.startTransaction().execute();
			try {
				const waiting = expect(
					sql`select 1`.execute(connection.client),
				).rejects.toMatchObject({
					code: "QUEUE_TIMEOUT",
				});
				await expect
					.poll(() => connection.getPoolStats?.())
					.toEqual({
						active: 1,
						idle: 0,
						waiting: 1,
					});
				await waiting;
			} finally {
				await tx.rollback().execute();
			}
			await sql`select 1`.execute(connection.client);
			expect(connection.getPoolStats?.()).toEqual({
				active: 0,
				idle: 1,
				waiting: 0,
			});
		} finally {
			await connection.destroy();
		}
	},
);

test.runIf(postgresUrl)(
	"reports the database's size with no limit",
	async () => {
		if (!postgresUrl) throw new Error("Missing test database URL");
		const adapter = new PostgresAdapter({ url: postgresUrl });
		const connection = await adapter.connect();
		try {
			const usage = await adapter.getStorageUsage(connection.client);
			expect(usage.usedBytes).toBeGreaterThan(0);
			expect(usage.limitBytes).toBeNull();
		} finally {
			await connection.destroy();
		}
	},
);
