import type { EnvironmentVariables, KyselyDb } from "@lucidcms/core/types";
import { sql } from "kysely";
import { durableSqlite } from "../index.js";
import { LucidSqlite } from "../worker.js";
import runPlatformTest, { type PlatformBindings } from "./platform.js";

export { LucidPlatformService } from "../platform.js";
export { LucidPlatformDatabase } from "./platform.js";
export { LucidSqlite, LucidSqliteService } from "../worker.js";

/** Caps the database at its current pages, so the next write that needs a page fills it. Needs workerd's experimental flag. */
export class FullSqlite extends LucidSqlite {
	fill() {
		const storage = this.ctx.storage.sql as SqlStorage & {
			setMaxPageCountForTest(count: number): void;
		};
		storage.setMaxPageCountForTest(1);
	}
}

const insert = (client: KyselyDb, code: string) =>
	client.insertInto("lucid_locales").values({ code }).executeTakeFirstOrThrow();

const locales = async (client: KyselyDb) =>
	(
		await client
			.selectFrom("lucid_locales")
			.select("code")
			.orderBy("code")
			.execute()
	).map((row) => row.code);

/** Run both sides of the RPC in workerd so handles, request cancellation and storage gates are real. */
export default {
	async fetch(request: Request, env: EnvironmentVariables & PlatformBindings) {
		const { pathname } = new URL(request.url);
		if (pathname.startsWith("/platform/")) {
			return runPlatformTest(pathname, env);
		}
		const placement =
			pathname === "/placement"
				? ({ locationHint: "weur", jurisdiction: "eu" } as const)
				: {};
		const adapter = await durableSqlite({
			name: pathname,
			...placement,
		}).resolve(env);
		const connection = await adapter.connect(env);
		const { client } = connection;
		try {
			if (pathname === "/command" || pathname === "/placement") {
				const command = await durableSqlite({
					name: pathname,
					binding: "COMMAND_DB",
					...placement,
				}).resolve(env);
				const remote = await command.connect(env);
				try {
					await command.migrateCoreToLatest(remote);
					await remote.client.transaction().execute((tx) => insert(tx, "en"));
					const rows = await locales(client);
					await command.dropAllTables(remote);
					return Response.json({
						rows,
						remaining: await adapter.inferSchema(client),
					});
				} finally {
					await remote.destroy();
				}
			}
			await adapter.migrateCoreToLatest(connection);
			switch (pathname) {
				case "/reset": {
					const tables = await adapter.inferSchema(client);
					await adapter.dropAllTables(connection);
					return Response.json({
						migrated: tables.some((table) => table.name === "lucid_locales"),
						remaining: await adapter.inferSchema(client),
					});
				}
				case "/savepoints": {
					const code = "en'GB";
					const inserted = await client
						.transaction()
						.execute(async (transaction) => {
							const result = await insert(transaction, code);
							const outer = await adapter.startSavepoint(transaction);
							await insert(transaction, "de");
							const inner = await adapter.startSavepoint(transaction);
							await insert(transaction, "fr");
							await inner.rollback();
							await outer.commit();
							return result;
						});
					return Response.json({
						count: Number(inserted.numInsertedOrUpdatedRows),
						rows: await locales(client),
					});
				}
				case "/failure": {
					const failed = await client
						.transaction()
						.execute(async (transaction) => {
							await insert(transaction, "en");
							await insert(transaction, "en");
						})
						.then(
							() => false,
							() => true,
						);
					return Response.json({ failed, rows: await locales(client) });
				}
				case "/discard": {
					const transaction = await client.startTransaction().execute();
					await insert(transaction, "en");
					const outer = await adapter.startSavepoint(transaction);
					await insert(transaction, "fr");
					await adapter.startSavepoint(transaction);
					await insert(transaction, "de");
					await outer.rollback();
					await insert(transaction, "es");
					await transaction.commit().execute();
					return Response.json(await locales(client));
				}
				case "/queued": {
					const transaction = await client.startTransaction().execute();
					const savepoint = await adapter.startSavepoint(transaction);
					const writes = ["en", "fr", "de"].map((code) =>
						insert(transaction, code),
					);
					await Promise.all([...writes, savepoint.rollback()]);
					await transaction.commit().execute();
					return Response.json(await locales(client));
				}
				case "/raw": {
					const ids = Array.from({ length: 101 }, (_, index) => index);
					try {
						await sql`select 1 where 1 in (${sql.join(ids)})`.execute(client);
						return Response.json(null);
					} catch (error) {
						return Response.json(error instanceof Error ? error.message : null);
					}
				}
				case "/large-values": {
					const text = "漢".repeat(27_000);
					const rows = Array.from({ length: 110 }, (_, i) => ({
						code: text + i,
					}));
					const query = client
						.insertInto("lucid_locales")
						.values(rows)
						.compile();
					return Response.json(query.parameters.length);
				}
				case "/references": {
					await insert(client, "en");
					const codes = Array.from({ length: 100 }, (_, index) =>
						String(index),
					);
					const rows = await client
						.selectFrom("lucid_locales")
						.select("code")
						.where("code", "in", [...codes, "en"])
						.where("is_deleted", "=", 0)
						.execute();
					return Response.json(rows);
				}
				case "/unions": {
					await insert(client, "en");
					const locales = client.selectFrom("lucid_locales").select("code");
					const branches = Array.from({ length: 26 }, (_, index) =>
						locales.where("code", "in", ["en", "fr", "de", String(index)]),
					);
					const rows = await locales
						.unionAll(branches)
						.orderBy("code")
						.offset(24)
						.limit(2)
						.execute();
					return Response.json(rows);
				}
				case "/permissions": {
					const role = await client
						.insertInto("lucid_roles")
						.values({ name: "Editor", locked: false })
						.returning("id")
						.executeTakeFirstOrThrow();
					const rows = await client
						.insertInto("lucid_role_permissions")
						.values(
							Array.from({ length: 34 }, (_, index) => ({
								role_id: role.id,
								permission: `edit:'${index}'`,
								core: index % 2 === 0,
							})),
						)
						.returning(["permission", "core"])
						.execute();
					return Response.json(rows);
				}
				case "/stream": {
					const query = client.selectFrom("lucid_locales").select("code");
					const stream = query.stream(0);
					return Response.json(
						await stream.next().then(
							() => false,
							(error) => error instanceof RangeError,
						),
					);
				}
				case "/isolation": {
					const transaction = await client.startTransaction().execute();
					await insert(transaction, "en");
					const savepoint = await adapter.startSavepoint(transaction);
					await insert(transaction, "de");
					await savepoint.commit();
					const concurrent = locales(client);
					await transaction.rollback().execute();
					return Response.json(await concurrent);
				}
				case "/abandoned": {
					const transaction = await client.startTransaction().execute();
					await insert(transaction, "en");
					await adapter.startSavepoint(transaction);
					await insert(transaction, "fr");
					await connection.destroy();
					const next = await adapter.connect(env);
					try {
						return Response.json(await locales(next.client));
					} finally {
						await next.destroy();
					}
				}
				case "/size": {
					const command = await durableSqlite({
						name: pathname,
						binding: "COMMAND_DB",
					}).resolve(env);
					const remote = await command.connect(env);
					try {
						return Response.json({
							app: await adapter.getStorageUsage(client),
							command: await command.getStorageUsage(remote.client),
							transaction: await client
								.transaction()
								.execute((transaction) => adapter.getStorageUsage(transaction))
								.then(
									() => null,
									(error: unknown) =>
										error instanceof Error ? error.message : null,
								),
						});
					} finally {
						await remote.destroy();
					}
				}
				case "/full": {
					const database = env.LUCID_DB as DurableObjectNamespace<FullSqlite>;
					await database.getByName(pathname).fill();
					const error = await insert(client, "x".repeat(100_000)).catch(
						(error: unknown) => error,
					);
					return Response.json({
						code: adapter.classifyError(error),
						message: error instanceof Error ? error.message : null,
					});
				}
				case "/foreign-key": {
					await sql`create table child (locale text references lucid_locales(code))`.execute(
						client,
					);
					const failed = await sql`insert into child values ('unknown')`
						.execute(client)
						.then(
							() => false,
							() => true,
						);
					return Response.json({ failed });
				}
				default:
					return new Response(null, { status: 404 });
			}
		} finally {
			await connection.destroy();
		}
	},
};
