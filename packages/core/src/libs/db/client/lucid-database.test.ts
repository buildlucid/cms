import { SqliteAdapter } from "@lucidcms/sqlite";
import {
	afterAll,
	beforeAll,
	describe,
	expect,
	expectTypeOf,
	test,
} from "vitest";
import { z } from "zod";
import createLucidDatabase from "../create-lucid-database.js";
import type { DatabaseConnection } from "../types.js";
import type { DatabaseCodec } from "./codecs/types.js";
import type LucidDatabase from "./lucid-database.js";
import QueryCountPlugin from "./query/count-plugin.js";
import type { QueryTerminalOptions } from "./query/executor.js";
import { defineTable } from "./table/definition.js";

type CodecTable = {
	id: number;
	value: string;
};

type JsonTable = {
	id: number;
	payload: { nested: unknown[] };
	label: string;
	scalar: unknown;
};

describe("LucidDatabase codecs", () => {
	let adapter: SqliteAdapter;
	let connection: DatabaseConnection;
	let database: LucidDatabase;
	let encodeCount = 0;
	let decodeCount = 0;

	const codec: DatabaseCodec<string, string> = {
		name: "test-wrapper",
		encodes: true,
		decodes: true,
		encode(value, context) {
			expect(context.columnType).toBe("text");
			encodeCount += 1;
			return `encoded(${value})`;
		},
		decode(value, context) {
			expect(context.columnType).toBe("text");
			decodeCount += 1;
			return value.slice("encoded(".length, -1);
		},
	};

	beforeAll(async () => {
		adapter = new SqliteAdapter({ database: ":memory:" });
		connection = await adapter.connect();
		const codecTable = defineTable<CodecTable>("test_codec", {
			columns: {
				id: { type: "integer" },
				value: { type: "text", codec },
			},
		});
		const jsonTable = defineTable<JsonTable>("test_json", {
			columns: {
				id: { type: "integer" },
				payload: { type: "json" },
				label: { type: "text" },
				scalar: { type: "json" },
			},
		});
		database = createLucidDatabase({
			client: connection.client,
			adapter,
			tables: [codecTable, jsonTable],
		});
		await connection.client.schema
			.createTable("test_codec")
			.addColumn("id", "integer", (column) => column.primaryKey())
			.addColumn("value", "text", (column) => column.notNull())
			.execute();
		await connection.client.schema
			.createTable("test_json")
			.addColumn("id", "integer", (column) => column.primaryKey())
			.addColumn("payload", "json", (column) => column.notNull())
			.addColumn("label", "text", (column) => column.notNull())
			.addColumn("scalar", "json", (column) => column.notNull())
			.execute();
	});

	afterAll(async () => {
		await connection.destroy();
	});

	test("encodes nested subquery values exactly once and decodes their path", async () => {
		const inserted = await database
			.withKysely(connection.client)
			.query("test.codec.insert", (db) =>
				db
					.$extendTables<{ test_codec: CodecTable }>()
					.insertInto("test_codec")
					.values({ id: 1, value: "one" }),
			)
			.many();
		expect(inserted.error).toBeUndefined();
		expect(encodeCount).toBe(1);

		encodeCount = 0;
		decodeCount = 0;
		const selected = await database
			.withKysely(database.kysely)
			.query("test.codec.select", (db) =>
				db.selectNoFrom(() => [
					database.fn
						.jsonArrayFrom(
							db
								.$extendTables<{ test_codec: CodecTable }>()
								.selectFrom("test_codec")
								.select("value")
								.where("value", "=", "one"),
						)
						.as("rows"),
				]),
			)
			.first();

		expect(selected).toEqual({
			error: undefined,
			data: { rows: [{ value: "one" }] },
		});
		expect(encodeCount).toBe(1);
		expect(decodeCount).toBe(1);

		encodeCount = 0;
		decodeCount = 0;
		const selectedFromCte = await database
			.query("test.codec.cte", (db) =>
				db
					.$extendTables<{ test_codec: CodecTable }>()
					.with("codec_rows", (qb) =>
						qb.selectFrom("test_codec").select(["id", "value"]),
					)
					.selectFrom("codec_rows")
					.select("value")
					.where("value", "=", "one"),
			)
			.first({ required: true });

		expect(selectedFromCte).toEqual({
			error: undefined,
			data: { value: "one" },
		});
		expect(encodeCount).toBe(1);
		expect(decodeCount).toBe(1);

		encodeCount = 0;
		decodeCount = 0;
		const selectedFromNamedCte = await database
			.query("test.codec.named-cte", (db) =>
				db
					.$extendTables<{ test_codec: CodecTable }>()
					.with("codec_rows(id, aliased_value)", (qb) =>
						qb
							.selectFrom("test_codec")
							.select(["id", "value"])
							.$castTo<{ id: number; aliased_value: string }>(),
					)
					.selectFrom("codec_rows")
					.select("aliased_value")
					.where("aliased_value", "=", "one"),
			)
			.first({ required: true });

		expect(selectedFromNamedCte).toEqual({
			error: undefined,
			data: { aliased_value: "one" },
		});
		expect(encodeCount).toBe(1);
		expect(decodeCount).toBe(1);
	});

	test("returns the validated schema output", async () => {
		const schema = z.object({ id: z.number() });
		const query = database.query("test.codec.validated", (db) =>
			db
				.$extendTables<{ test_codec: CodecTable }>()
				.selectFrom("test_codec")
				.select(["id", "value"]),
		);
		const selected = await query.many({ schema });

		expect(selected).toEqual({ error: undefined, data: [{ id: 1 }] });
		if (!selected.error) {
			expectTypeOf(selected.data).toEqualTypeOf<Array<{ id: number }>>();
		}

		const options: QueryTerminalOptions<typeof schema> = {};
		// @ts-expect-error An optional schema leaves the row type unknown.
		expectTypeOf(query.many).toBeCallableWith(options);
	});

	test("returns validation details when a result does not match its schema", async () => {
		const selected = await database
			.query("test.codec.invalid-response", (db) =>
				db
					.$extendTables<{ test_codec: CodecTable }>()
					.selectFrom("test_codec")
					.select(["id", "value"]),
			)
			.many({ schema: z.object({ id: z.string() }) });

		expect(selected.data).toBeUndefined();
		expect(selected.error?.status).toBe(400);
		expect(selected.error?.issues?.[0]?.path).toEqual([0, "id"]);
	});

	test("returns a not-found error when a required first row is missing", async () => {
		const selected = await database
			.query("test.codec.required", (db) =>
				db
					.$extendTables<{ test_codec: CodecTable }>()
					.selectFrom("test_codec")
					.select("id")
					.where("id", "=", 999),
			)
			.first({ required: true });

		expect(selected).toEqual({
			data: undefined,
			error: { status: 404 },
		});
	});

	test("applies codecs to updates, predicates and returning rows", async () => {
		encodeCount = 0;
		decodeCount = 0;
		const updated = await database
			.query("test.codec.update", (db) =>
				db
					.$extendTables<{ test_codec: CodecTable }>()
					.updateTable("test_codec")
					.set({ value: "two" })
					.where("value", "=", "one")
					.returning("value"),
			)
			.first({ required: true });

		expect(updated).toEqual({ error: undefined, data: { value: "two" } });
		expect(encodeCount).toBe(2);
		expect(decodeCount).toBe(1);
	});

	test("decodes declared JSON paths without parsing JSON-looking text", async () => {
		const row = {
			id: 1,
			payload: { nested: ['["still text"]', { enabled: true }] },
			label: '["still text"]',
			scalar: "a JSON string value",
		};
		const inserted = await database
			.query("test.json.insert", (db) =>
				db
					.$extendTables<{ test_json: JsonTable }>()
					.insertInto("test_json")
					.values(row),
			)
			.many();
		expect(inserted.error).toBeUndefined();

		const selected = await database
			.query("test.json.aggregate", (db) =>
				db.selectNoFrom(() => [
					database.fn
						.jsonArrayFrom(
							db
								.$extendTables<{ test_json: JsonTable }>()
								.selectFrom("test_json")
								.select(["id", "payload", "label", "scalar"]),
						)
						.as("rows"),
				]),
			)
			.first({ required: true });

		expect(selected).toEqual({ error: undefined, data: { rows: [row] } });
	});

	test("splits on compiled parameters, including conflict updates, and decodes returning rows", async () => {
		class SmallSqliteAdapter extends SqliteAdapter {
			override readonly limits = {
				maxQueryParameters: 5,
				maxIdentifierBytes: null,
			};
		}
		const queries = new QueryCountPlugin();
		const limited = createLucidDatabase({
			client: connection.client,
			adapter: new SmallSqliteAdapter({ database: ":memory:" }),
			registry: database.tables,
		}).withPlugin(queries);
		const items = [31, 32, 33, 34, 35].map((id) => ({ id, value: String(id) }));
		const results = new QueryCountPlugin();
		const insert = limited.batch("test.codec.insert", items, (db, rows) =>
			db
				.$extendTables<{ test_codec: CodecTable }>()
				.insertInto("test_codec")
				.values(rows)
				.onConflict((oc) => oc.column("id").doUpdateSet({ value: "changed" }))
				.returningAll()
				.withPlugin(results),
		);
		expect(queries.count).toBe(0);
		const result = await insert.many();
		expectTypeOf(result.data).toEqualTypeOf<CodecTable[] | undefined>();
		expect(result).toEqual({ error: undefined, data: items });
		expect(queries.count).toBe(3);
		expect(results.count).toBe(3);

		const invalid = await insert.many({
			schema: z.object({ id: z.number().max(34) }),
		});
		expect(invalid.error?.issues?.[0]?.path).toEqual([4, "id"]);

		const oversized = await limited
			.batch("test.oversized", [[31, 32, 33, 34, 35, 36]], (db, [ids]) =>
				db
					.$extendTables<{ test_codec: CodecTable }>()
					.selectFrom("test_codec")
					.select("id")
					.where("id", "in", ids ?? []),
			)
			.many();
		expect(oversized.error?.databaseCode).toBe("parameter-limit");
	});

	test("preserves Kysely write results and lets either terminal discard them", async () => {
		const inserted = await database
			.batch("test.insert", [{ id: 41, value: "hello" }], (db, rows) =>
				db
					.$extendTables<{ test_codec: CodecTable }>()
					.insertInto("test_codec")
					.values(rows),
			)
			.many();
		expect(inserted.data?.[0]?.numInsertedOrUpdatedRows).toBe(1n);

		const update = await database
			.query("test.update", (db) =>
				db
					.$extendTables<{ test_codec: CodecTable }>()
					.updateTable("test_codec")
					.set({ value: "world" })
					.where("id", "=", 41),
			)
			.run();
		expect(update).toEqual({ data: undefined, error: undefined });
		const removed = await database
			.batch("test.remove", [41], (db, ids) =>
				db
					.$extendTables<{ test_codec: CodecTable }>()
					.deleteFrom("test_codec")
					.where("id", "in", ids),
			)
			.run();
		expect(removed).toEqual({ data: undefined, error: undefined });
		expect(
			await connection.client
				.$extendTables<{ test_codec: CodecTable }>()
				.selectFrom("test_codec")
				.select("id")
				.where("id", "=", 41)
				.execute(),
		).toEqual([]);
	});

	test("rejects a batch built on a connection outside its transaction", async () => {
		const other = await new SqliteAdapter({ database: ":memory:" }).connect();
		try {
			await other.client.transaction().execute(async (tx) => {
				const result = await database
					.withKysely(tx)
					.batch("test.foreign", [{ id: 51, value: "outside" }], (_, rows) =>
						database.kysely
							.$extendTables<{ test_codec: CodecTable }>()
							.insertInto("test_codec")
							.values(rows),
					)
					.run();
				expect(result.error?.status).toBe(500);
			});
			const leaked = await database.kysely
				.$extendTables<{ test_codec: CodecTable }>()
				.selectFrom("test_codec")
				.select("id")
				.where("id", "=", 51)
				.execute();
			expect(leaked).toEqual([]);
		} finally {
			await other.destroy();
		}
	});

	test("handles construction failures inside the managed envelope", async () => {
		const selected = await database
			.query("test.codec.invalid", () => {
				throw new Error("query could not be built");
			})
			.many();

		expect(selected.data).toBeUndefined();
		expect(selected.error?.status).toBe(500);
		expect(selected.error?.databaseCode).toBeUndefined();
	});
});
