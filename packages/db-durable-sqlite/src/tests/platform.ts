import type { KyselyDb } from "@lucidcms/core/types";
import { sql } from "kysely";
import { durableSqlite } from "../index.js";
import {
	getPlatformDatabase,
	LucidPlatformDatabase as Base,
	type LucidPlatformService,
} from "../platform.js";

const publishedTitle = (storage: SqlStorage) => {
	const row = storage
		.exec<{ title: string }>(
			"SELECT title FROM posts WHERE id = 1 AND published = 1",
		)
		.toArray()[0];
	return row?.title ?? null;
};

export class LucidPlatformDatabase extends Base {
	publicGeneration() {
		return this.scopedCacheGeneration(publishedTitle);
	}
}

export type PlatformBindings = {
	LUCID_DATABASES: DurableObjectNamespace<LucidPlatformDatabase>;
	SITE_A: Service<LucidPlatformService>;
	SITE_B: Service<LucidPlatformService>;
	UNASSIGNED: Service<LucidPlatformService>;
};

const siteA = { site: "site-a" };
const siteB = { site: "site-b" };

const failure = (operation: Promise<unknown>) =>
	operation.then(
		() => null,
		(error: unknown) => (error instanceof Error ? error.message : null),
	);

const write = async (
	service: Service<LucidPlatformService>,
	marker: string,
) => {
	const env = { LUCID_DB: service };
	const adapter = await durableSqlite().resolve(env);
	const connection = await adapter.connect(env);
	const { client } = connection;
	try {
		await adapter.migrateCoreToLatest(connection);
		await sql`create table markers (value text)`.execute(client);

		await client.transaction().execute(async (tx) => {
			await sql`insert into markers values (${marker})`.execute(tx);
		});
		const transaction = await client.startTransaction().execute();
		await sql`delete from markers`.execute(transaction);
		await transaction.rollback().execute();

		const { rows } = await sql<{
			value: string;
		}>`select value from markers`.execute(client);
		return rows.map((row) => row.value);
	} finally {
		await connection.destroy();
	}
};

/** Exercises the same service bindings from separate site configurations, with a trusted namespace for status changes. */
const runPlatformTest = async (path: string, env: PlatformBindings) => {
	if (path === "/platform/checkpoint") {
		const assignment = { site: "backup" };
		const site = getPlatformDatabase(env, assignment);
		const unassigned = await failure(site.checkpoint());
		await site.setStatus(assignment, "active");
		const active = await failure(site.checkpoint());
		await site.setStatus(assignment, "maintenance");
		const maintenance = await failure(site.checkpoint());
		await site.setStatus(assignment, "suspended");
		const { assignment: captured, bookmark } = await site.checkpoint();

		return Response.json({
			unassigned,
			active,
			maintenance,
			captured,
			bookmark,
			paused: !(await site.isActive()),
		});
	}

	if (path === "/platform/maintenance") {
		const assignment = { site: "deployment" };
		const site = getPlatformDatabase(env, assignment);
		await site.setStatus(assignment, "maintenance");
		using task = await site.open(1);
		await site.setStatus(assignment, "maintenance");
		using result = await task.query("SELECT 1 AS ok", []);
		await site.setStatus(assignment, "active");
		const active = await failure(site.open(1));
		await site.setStatus(assignment, "maintenance");

		return Response.json({
			rows: result.rows,
			active,
			reopened: await failure(site.open(1)),
			reused: await failure(task.query("SELECT 1", [])),
		});
	}

	const first = getPlatformDatabase(env, siteA);
	const second = getPlatformDatabase(env, siteB);
	await first.setStatus(siteA, "active");
	await second.setStatus(siteB, "active");

	if (path === "/platform/isolation") {
		return Response.json({
			first: await write(env.SITE_A, "a"),
			second: await write(env.SITE_B, "b"),
		});
	}

	if (path === "/platform/cache") {
		using session = await first.open();
		const query = async (statement: string) => {
			using result = await session.query(statement, []);
			return result.rows;
		};

		const other = await second.cacheGeneration();
		await query(
			"CREATE TABLE articles (id INTEGER PRIMARY KEY, visible INTEGER)",
		);
		const initial = await first.cacheGeneration();
		await query("INSERT INTO articles VALUES (1, 1) RETURNING id");
		const published = await first.cacheGeneration();
		const read = await query("SELECT visible FROM articles");
		await query("DELETE FROM articles WHERE id = 2");
		const unchanged = await first.cacheGeneration();

		{
			using transaction = await session.begin();
			using _removed = await transaction.query("DELETE FROM articles", []);
			await transaction.rollback();
		}
		const rollback = await first.cacheGeneration();

		{
			using transaction = await session.begin();
			using child = await transaction.savepoint();
			using _hidden = await child.query("UPDATE articles SET visible = 0", []);
			using saved = await child.commit();
			using committed = await transaction.commit();
			if (!saved.committed || !committed.committed) {
				throw new Error("Commit failed");
			}
		}
		const hidden = await first.cacheGeneration();

		const after = await query(
			"UPDATE articles SET visible = 1; SELECT visible FROM articles",
		);
		const restored = await first.cacheGeneration();

		await first.setStatus(siteA, "suspended");
		const suspended = await first.cacheGeneration();
		await first.setStatus(siteA, "active");

		return Response.json({
			read,
			after,
			changed: new Set([
				initial,
				published,
				hidden,
				restored,
				await first.cacheGeneration(),
			]).size,
			unchanged: published === unchanged && published === rollback,
			isolated: other === (await second.cacheGeneration()),
			suspended,
		});
	}

	if (path === "/platform/content") {
		const bindings = { LUCID_DB: env.SITE_A, LUCID_PLATFORM: env.SITE_A };
		const adapter = await durableSqlite().resolve(bindings);
		const connection = await adapter.connect(bindings);
		const { client } = connection;
		const changes = async (run: () => Promise<unknown>) => {
			const before = await first.contentGeneration();
			await run();
			return before !== (await first.contentGeneration());
		};
		const save = (db: KyselyDb) =>
			db
				.insertInto("lucid_rate_limit_counters")
				.values({
					key: crypto.randomUUID(),
					count: 1,
					reset_at: new Date(0).toISOString(),
				})
				.execute();
		try {
			await adapter.migrateCoreToLatest(connection);
			await sql`create table quotes (value text)`.execute(client);
			await sql`create table plugin_quotes (value text)`.execute(client);
			const site = await first.cacheGeneration();

			return Response.json({
				save: await changes(() => save(client)),
				plugin: await changes(() =>
					sql`insert into "plugin_quotes" values ('one')`.execute(client),
				),
				commit: await changes(() => client.transaction().execute(save)),
				read: await changes(() =>
					sql`with q as (select * from quotes) select * from q`.execute(client),
				),
				siteChanged: site !== (await first.cacheGeneration()),
				marked: await changes(() => adapter.markContentChanged(client)),
				markedCommit: await changes(() =>
					client.transaction().execute(async (tx) => {
						await save(tx);
						await adapter.markContentChanged(tx, ["page"]);
						await adapter.markContentChanged(tx);
					}),
				),
				customTable: await changes(() =>
					client.transaction().execute(async (tx) => {
						await sql`insert into quotes values ('one')`.execute(tx);
						await save(tx);
					}),
				),
				severalStatements: await changes(() =>
					sql`delete from "lucid_rate_limit_counters"; delete from quotes`.execute(
						client,
					),
				),
				resumed: await changes(async () => {
					await first.setStatus(siteA, "suspended");
					const served = [
						await first.contentGeneration(),
						await first.lastContentChange(),
					];
					if (served.some((value) => value !== null)) {
						throw new Error("Still served");
					}
					await first.setStatus(siteA, "active");
				}),
			});
		} finally {
			await connection.destroy();
		}
	}

	if (path === "/platform/tags") {
		const bindings = { LUCID_DB: env.SITE_A, LUCID_PLATFORM: env.SITE_A };
		const adapter = await durableSqlite().resolve(bindings);
		const connection = await adapter.connect(bindings);
		const { client } = connection;
		const last = async (...tags: string[]) => first.lastContentChange(tags);
		try {
			await adapter.markContentChanged(client);
			const generation = await first.contentGeneration();
			const unseen = await last("live", "latest");

			await client.transaction().execute(async (tx) => {
				const savepoint = await adapter.startSavepoint(tx);
				await adapter.markContentChanged(tx, ["page", "latest"]);
				await savepoint.commit();
				await adapter.markContentChanged(tx, ["latest"]);
			});
			const tx = await client.startTransaction().execute();
			await adapter.markContentChanged(tx, ["live"]);
			await tx.rollback().execute();
			const saved = [await last("live"), await last("live", "latest")];

			await adapter.markContentChanged(client, ["page", "live"]);
			const released = [await last("live"), await last("latest")];
			const changes = await first.lastContentChange();
			const kept = generation === (await first.contentGeneration());

			await adapter.markContentChanged(client, ["x".repeat(70_000)]);
			return Response.json({
				unseen,
				saved,
				released,
				changes,
				kept,
				outgrown: {
					kept: generation === (await first.contentGeneration()),
					changes: await first.lastContentChange(),
				},
			});
		} finally {
			await connection.destroy();
		}
	}

	if (path === "/platform/scopes") {
		using session = await first.open();
		const database = env.LUCID_DATABASES.getByName(siteA.site);
		const current = () => database.publicGeneration();
		const run = async (statement: string) => {
			using _result = await session.query(statement, []);
		};

		const missing = (await current()) === (await first.cacheGeneration());
		await run(
			"CREATE TABLE posts (id INTEGER PRIMARY KEY, title TEXT, published INTEGER); INSERT INTO posts VALUES (1, 'live', 1), (2, 'draft', 0)",
		);
		const original = await current();
		const global = await first.cacheGeneration();
		await run("UPDATE posts SET title = 'edit' WHERE id = 2");
		const draft = await current();
		const rotated = global !== (await first.cacheGeneration());

		{
			using tx = await session.begin();
			using _hide = await tx.query("DELETE FROM posts", []);
			await tx.rollback();
		}
		const rollback = await current();

		{
			using tx = await session.begin();
			using savepoint = await tx.savepoint();
			using _hide = await savepoint.query("DELETE FROM posts", []);
			await savepoint.rollback();
			using _edit = await tx.query(
				"UPDATE posts SET title = 'next' WHERE id = 2",
				[],
			);
			using committed = await tx.commit();
			if (!committed.committed) throw new Error(committed.message);
		}
		const afterSavepoint = await current();

		await run(
			"CREATE TRIGGER publish AFTER UPDATE ON posts WHEN NEW.id = 2 BEGIN UPDATE posts SET title = NEW.title WHERE id = 1; END",
		);
		{
			using tx = await session.begin();
			using child = await tx.savepoint();
			using _update = await child.query(
				"UPDATE posts SET title = 'published' WHERE id = 2",
				[],
			);
			using saved = await child.commit();
			using committed = await tx.commit();
			if (!saved.committed || !committed.committed) {
				throw new Error("Commit failed");
			}
		}
		const published = await current();

		await run("UPDATE posts SET published = 0 WHERE id = 1");
		const hidden = (await current()) === (await first.cacheGeneration());
		await run("UPDATE posts SET published = 1 WHERE id = 1");
		const restored = await current();

		await run("UPDATE posts SET title = 'temporary' WHERE id = 1");
		await run("UPDATE posts SET title = 'published' WHERE id = 1");
		const reverted = await current();

		await run("UPDATE posts SET title = hex(zeroblob(33000)) WHERE id = 1");
		const oversized = (await current()) === (await first.cacheGeneration());
		await run("UPDATE posts SET title = 'published' WHERE id = 1");
		const recovered = await current();

		await first.setStatus(siteA, "suspended");
		const suspended = await current();
		await first.setStatus(siteA, "active");
		const resumed = await current();

		return Response.json({
			missing,
			oversized,
			rotated,
			hidden,
			suspended,
			stable:
				original === draft && draft === rollback && rollback === afterSavepoint,
			keys: new Set([
				original,
				published,
				restored,
				reverted,
				recovered,
				resumed,
			]).size,
		});
	}

	using session = await env.SITE_A.getByName("lucid", {});

	if (path === "/platform/access") {
		const admin = session as typeof session & {
			checkpoint: typeof first.checkpoint;
			reset(): Promise<void>;
			setStatus: typeof first.setStatus;
		};
		return Response.json({
			active: await env.UNASSIGNED.isActive(),
			unassigned: await failure(env.UNASSIGNED.getByName("lucid", {})),
			name: await failure(env.SITE_A.getByName("site-b", {})),
			jurisdiction: await failure(
				env.SITE_A.getByName("lucid", { jurisdiction: "eu" }),
			),
			location: await failure(
				env.SITE_A.getByName("lucid", { locationHint: "weur" }),
			),
			assignment: await failure(first.setStatus(siteB, "active")),
			checkpoint: await failure(admin.checkpoint()),
			reset: await failure(admin.reset()),
			status: await failure(admin.setStatus(siteA, "suspended")),
		});
	}

	await first.setStatus(siteA, "maintenance");
	const maintenance = await failure(env.SITE_A.getByName("lucid", {}));
	const query = await failure(session.query("SELECT 1", []));

	await first.setStatus(siteA, "suspended");
	const suspended = await failure(env.SITE_A.getByName("lucid", {}));
	const begin = await failure(session.begin());
	const active = await env.SITE_A.isActive();
	const otherActive = await env.SITE_B.isActive();

	await first.setStatus(siteA, "active");
	using fresh = await env.SITE_A.getByName("lucid", {});

	return Response.json({
		maintenance,
		query,
		suspended,
		begin,
		active,
		otherActive,
		previous: await failure(session.databaseSize()),
		resumed: (await fresh.databaseSize()) > 0,
	});
};

export default runPlatformTest;
