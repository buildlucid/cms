import type { Diagnostics } from "@lucidcms/core/types";
import { expect, test } from "#harness/vitest";
import { RESTRICTED_STORY_KEY } from "#shared/config/collections/restricted-story";
import { STORY_KEY } from "#shared/config/collections/story";
import { createDocument, titled } from "#shared/helpers/documents";

test("diagnostics counts documents across the registered collections", async ({
	lucid,
}) => {
	const admin = await lucid.admin();
	const keys = [STORY_KEY, RESTRICTED_STORY_KEY];
	for (const key of keys) {
		await createDocument(admin, key, titled("Diagnostics"));
	}

	const response = await admin.request<{ data: Diagnostics }>({
		path: "/api/v1/diagnostics",
	});
	expect(response.status).toBe(200);
	const { collections } = response.body.data.content;
	for (const key of keys) {
		const collection = collections.find((entry) => entry.key === key);
		// Other tests may be writing to the same collections on a served Worker.
		expect(collection?.documents).toBeGreaterThan(0);
	}
});
