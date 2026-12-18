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
