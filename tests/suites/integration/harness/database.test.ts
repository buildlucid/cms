import { expect, type Lucid, test } from "#harness/vitest";
import {
	DATABASE_ROUTE,
	type DatabaseProbes,
} from "#shared/config/fragments/database";

const probe = async <Name extends keyof DatabaseProbes>(
	lucid: Lucid,
	name: Name,
) => {
	const admin = await lucid.admin();
	const response = await admin.request<{ data: DatabaseProbes[Name] }>({
		method: "POST",
		path: `${DATABASE_ROUTE}/${name}`,
	});
	expect(response.status).toBe(200);
	return response.body.data;
};

test("an upsert in a kept savepoint updates the row, and the outer rollback removes it", async ({
	lucid,
}) => {
	const result = await probe(lucid, "upsert");
	const { id } = result.inserted;

	expect(result.inserted.count).toBe(1);
	expect(result.updated).toEqual({
		id,
		count: 2,
		reset_at: "2026-01-02T03:04:05.678Z",
	});
	expect(result.beforeRollback).toEqual([{ id, count: 2 }]);
	expect(result.afterRollback).toEqual([]);
});

test("rolling back a batch whose later group fails also removes its earlier groups", async ({
	lucid,
}) => {
	const result = await probe(lucid, "batch");

	expect(result.insertedBeforeFailure).toBe(500);
	expect(result.code).toBe("unique-violation");
	expect(result.remaining).toEqual([]);
});

test("a missing referenced row is reported as a foreign key violation", async ({
	lucid,
}) => {
	const result = await probe(lucid, "foreign-key");

	expect(result.code).toBe("foreign-key-violation");
});

test("JSON columns return the stored object", async ({ lucid }) => {
	const result = await probe(lucid, "json");

	expect(result.preferences).toEqual({
		previewOpen: { page: true, story: false },
	});
});
