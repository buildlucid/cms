import type { Diagnostics } from "@lucidcms/core/types";
import { expect, test } from "#harness/vitest";

test("diagnostics give the database's size, with a limit only where the platform has one", async ({
	lucid,
}) => {
	const admin = await lucid.admin();
	const response = await admin.request<{ data: Diagnostics }>({
		path: "/api/v1/diagnostics",
	});
	expect(response.status).toBe(200);
	const { adapter, storage } = response.body.data.database;
	expect(storage?.usedBytes).toBeGreaterThan(0);
	expect(storage?.limitBytes).toBe(
		adapter === "durable-sqlite" ? 10_000_000_000 : null,
	);
});
