import { expect, test, vi } from "vitest";
import { durableSqlite } from "./index.js";

test("an environment callback gives the build its binding and Worker from the build's env", async () => {
	const runtime = durableSqlite((env) => ({
		binding: String(env.DB_BINDING),
		worker: String(env.DB_WORKER),
	})).hooks?.runtime;
	const env = { DB_BINDING: "SITE_DB", DB_WORKER: "site-42" };

	expect(typeof runtime === "function" ? await runtime(env) : runtime).toEqual([
		{
			type: "cloudflare:durable-object",
			custom: {
				binding: "SITE_DB",
				exportName: "LucidSqlite",
				service: "LucidSqliteService",
				worker: "site-42",
			},
		},
	]);
});

test("an async environment callback places the database from the env each connection opens with", async () => {
	const service = { fetch: vi.fn(), getByName: vi.fn(async () => ({})) };
	const adapter = await durableSqlite(async (env) =>
		env.SITE === "eu-site"
			? { name: "eu-site", locationHint: "weur", jurisdiction: "eu" }
			: {},
	).resolve({});

	const connection = await adapter.connect({
		LUCID_DB: service,
		SITE: "eu-site",
	});
	await connection.destroy();
	expect(service.getByName).toHaveBeenCalledWith("eu-site", {
		locationHint: "weur",
		jurisdiction: "eu",
	});
});

test("reports live plan limits and keeps a lower setting scoped to its connection", async () => {
	const databaseSize = vi.fn(async () => 42);
	const service = { fetch: vi.fn(), getByName: async () => ({ databaseSize }) };
	let hosted = 1_000_000_000;
	const env = {
		LUCID_DB: service,
		LUCID_PLATFORM: { databaseLimitBytes: async () => hosted },
	};
	const adapter = await durableSqlite((values) => ({
		maxDatabaseBytes: Number(values.LIMIT ?? 10_000_000_000),
	})).resolve({});
	const first = await adapter.connect(env);
	const second = await adapter.connect({ ...env, LIMIT: "500000000" });
	try {
		expect(await adapter.getStorageUsage(first.client)).toEqual({
			usedBytes: 42,
			limitBytes: 1_000_000_000,
		});
		hosted = 5_000_000_000;
		expect(await adapter.getStorageUsage(first.client)).toEqual({
			usedBytes: 42,
			limitBytes: 5_000_000_000,
		});
		expect(await adapter.getStorageUsage(second.client)).toEqual({
			usedBytes: 42,
			limitBytes: 500_000_000,
		});
	} finally {
		await first.destroy();
		await second.destroy();
	}
});

test("only a hosted site's database hears about content changes", async () => {
	const markContentChanged = vi.fn(async () => {});
	const env = {
		LUCID_DB: {
			fetch: vi.fn(),
			getByName: async () => ({ markContentChanged }),
		},
	};
	const adapter = await durableSqlite().resolve({});
	const own = await adapter.connect(env);
	const hosted = await adapter.connect({ ...env, LUCID_PLATFORM: {} });
	try {
		await adapter.markContentChanged(own.client);
		expect(markContentChanged).not.toHaveBeenCalled();
		await adapter.markContentChanged(hosted.client, ["posts"]);
		expect(markContentChanged).toHaveBeenCalledExactlyOnceWith(["posts"]);
	} finally {
		await own.destroy();
		await hosted.destroy();
	}
});
