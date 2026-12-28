import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";
import { rolldown } from "rolldown";
import { afterAll, beforeAll, expect, test } from "vitest";

let miniflare: Miniflare;

const platformService = (site: string) => ({
	type: "worker" as const,
	worker: "cms",
	exportName: "LucidPlatformService",
	props: { site },
});

beforeAll(async () => {
	const bundle = await rolldown({
		input: fileURLToPath(new URL("./tests/worker.ts", import.meta.url)),
		platform: "node",
		external: [/^cloudflare:/, /^node:/],
		resolve: { extensionAlias: { ".js": [".ts", ".js"] } },
	});
	const {
		output: [entry],
	} = await bundle.generate({ format: "esm", codeSplitting: false });
	await bundle.close();
	miniflare = new Miniflare({
		workers: [
			{
				config: {
					name: "cms",
					compatibilityDate: "2026-12-08",
					compatibilityFlags: ["nodejs_compat"],
					env: {
						LUCID_DATABASES: {
							type: "durable-object",
							worker: "cms",
							exportName: "LucidPlatformDatabase",
						},
						SITE_A: platformService("site-a"),
						SITE_B: platformService("site-b"),
						UNASSIGNED: platformService("unassigned"),
						COMMAND_DB: {
							type: "worker",
							worker: "cms",
							exportName: "LucidSqliteService",
						},
						LUCID_DB: {
							type: "durable-object",
							worker: "cms",
							exportName: "LucidSqlite",
						},
					},
					exports: {
						LucidPlatformDatabase: {
							type: "durable-object",
							storage: "sqlite",
						},
						LucidPlatformService: { type: "worker" },
						LucidSqlite: { type: "durable-object", storage: "sqlite" },
						LucidSqliteService: { type: "worker" },
					},
					manifest: {
						mainModule: "index.mjs",
						modules: { "index.mjs": { type: "esm", contents: entry.code } },
					},
				},
			},
			{
				config: {
					name: "full",
					compatibilityDate: "2026-12-08",
					compatibilityFlags: ["nodejs_compat", "experimental"],
					env: {
						LUCID_DB: {
							type: "durable-object",
							worker: "full",
							exportName: "FullSqlite",
						},
					},
					exports: {
						FullSqlite: { type: "durable-object", storage: "sqlite" },
					},
					manifest: {
						mainModule: "index.mjs",
						modules: { "index.mjs": { type: "esm", contents: entry.code } },
					},
				},
			},
		],
	});
});

afterAll(async () => miniflare?.dispose());

const run = async (name: string): Promise<unknown> => {
	const response = await miniflare.dispatchFetch(`http://localhost/${name}`);
	if (!response.ok) throw new Error(await response.text());
	return response.json();
};

test("migrates and resets the complete Lucid schema", async () => {
	expect(await run("reset")).toEqual({ migrated: true, remaining: [] });
});

test("a command can migrate through the private service and the app reads the same database", async () => {
	expect(await run("command")).toEqual({ rows: ["en"], remaining: [] });
});

test("a placed database is reached through the private service too, as local workerd skips its jurisdiction", async () => {
	expect(await run("placement")).toEqual({ rows: ["en"], remaining: [] });
});

test("service bindings isolate two sites using the same logical database and table names", async () => {
	expect(await run("platform/isolation")).toEqual({
		first: ["a"],
		second: ["b"],
	});
});

test("cache generations follow committed writes, including savepoints and batches ending in a read", async () => {
	expect(await run("platform/cache")).toEqual({
		read: [{ visible: 1 }],
		after: [{ visible: 1 }],
		changed: 5,
		unchanged: true,
		isolated: true,
		suspended: null,
	});
});

test("the content generation follows custom tables and changes to all content, not every write", async () => {
	expect(await run("platform/content")).toEqual({
		save: false,
		plugin: false,
		commit: false,
		read: false,
		siteChanged: true,
		marked: true,
		markedCommit: true,
		customTable: true,
		severalStatements: true,
		resumed: true,
	});
});

test("a content change numbers only its own tags, until the list is too long to read on every request", async () => {
	expect(await run("platform/tags")).toEqual({
		unseen: 0,
		saved: [0, 1],
		released: [2, 1],
		changes: 2,
		kept: true,
		outgrown: { kept: false, changes: 0 },
	});
});

test("managed scopes keep unchanged public data warm and retire keys on publication, withdrawal and resume", async () => {
	expect(await run("platform/scopes")).toEqual({
		missing: true,
		oversized: true,
		rotated: true,
		stable: true,
		keys: 6,
		hidden: true,
		suspended: null,
	});
});

test("site bindings reject other names and placements and grant no control over the object", async () => {
	const outside = "Database outside the assigned site.";
	expect(await run("platform/access")).toEqual({
		active: false,
		unassigned: "Site database unavailable.",
		name: outside,
		jurisdiction: outside,
		location: outside,
		assignment: "Invalid platform site or status.",
		checkpoint: expect.stringContaining(
			'does not implement the method "checkpoint"',
		),
		reset: expect.stringContaining('does not implement the method "reset"'),
		status: expect.stringContaining(
			'does not implement the method "setStatus"',
		),
	});
});

test("only suspended sites can provide a database checkpoint", async () => {
	const denied = "Suspend the site before taking a checkpoint.";
	expect(await run("platform/checkpoint")).toEqual({
		unassigned: denied,
		active: denied,
		maintenance: denied,
		captured: { site: "backup" },
		bookmark: expect.any(String),
		paused: true,
	});
});

test("maintenance access survives a repeated pause and expires before the next deployment", async () => {
	expect(await run("platform/maintenance")).toEqual({
		rows: [{ ok: 1 }],
		active: "Site database unavailable.",
		reopened: "Site database unavailable.",
		reused: "Site database access expired.",
	});
});

test("pausing one site rejects new connections and permanently revokes its existing handles", async () => {
	const expired = "Site database access expired.";
	expect(await run("platform/pause")).toEqual({
		maintenance: "Site database unavailable.",
		query: expired,
		suspended: "Site database unavailable.",
		begin: expired,
		active: false,
		otherActive: true,
		previous: expired,
		resumed: true,
	});
});

test("resumes the parent after rolling back a nested savepoint", async () => {
	expect(await run("savepoints")).toEqual({ count: 1, rows: ["de", "en'GB"] });
});

test("rolls back previous writes when a statement fails", async () => {
	expect(await run("failure")).toEqual({ failed: true, rows: [] });
});

test("discarding an outer savepoint also discards its active child", async () => {
	expect(await run("discard")).toEqual(["en", "es"]);
});

test("queued writes stay inside the savepoint that issued them", async () => {
	expect(await run("queued")).toEqual([]);
});

test("reads large reference lists with additional filters", async () => {
	expect(await run("references")).toEqual([{ code: "en" }]);
});

test("reports the remaining parameter count for oversized raw SQL", async () => {
	expect(await run("raw")).toContain("101 bound parameters");
});

test("keeps individual bindings for batching when packed UTF-8 would exceed SQLite's string limit", async () => {
	expect(await run("large-values")).toBe(110);
});

test("keeps duplicates and applies pagination across a large UNION ALL with packed lists", async () => {
	expect(await run("unions")).toEqual([{ code: "en" }, { code: "en" }]);
});

test("inserts a role's permissions in one statement above the parameter limit", async () => {
	expect(await run("permissions")).toEqual(
		Array.from({ length: 34 }, (_, index) => ({
			permission: `edit:'${index}'`,
			core: index % 2 === 0 ? 1 : 0,
		})),
	);
});

test("rejects an invalid stream chunk size before reading rows", async () => {
	expect(await run("stream")).toBe(true);
});

test("keeps another reader outside a transaction including released savepoints", async () => {
	expect(await run("isolation")).toEqual([]);
});

test(
	"destroy rolls back an abandoned transaction without waiting for expiry",
	{ timeout: 5000 },
	async () => {
		expect(await run("abandoned")).toEqual([]);
	},
);

test("reads the database size through the namespace and the private service, but not inside a transaction", async () => {
	const { app, command, transaction } = (await run("size")) as {
		app: { usedBytes: number; limitBytes: number };
		command: unknown;
		transaction: string;
	};
	expect(app.usedBytes).toBeGreaterThan(0);
	expect(app.limitBytes).toBe(10_000_000_000);
	expect(command).toEqual(app);
	expect(transaction).toBe(
		"Read the Durable SQLite size outside a transaction.",
	);
});

test("classifies a write that fills the database as storage-full", async () => {
	const worker = await miniflare.getWorker("full");
	const response = await worker.fetch("http://localhost/full");
	expect(await response.json()).toEqual({
		code: "storage-full",
		message: "database or disk is full: SQLITE_FULL",
	});
});

test("enforces foreign keys", async () => {
	expect(await run("foreign-key")).toEqual({ failed: true });
});
