import { randomUUID } from "node:crypto";
import { describe, expect, requires, test } from "#harness/vitest";
import { createDocument, readDocument } from "#shared/helpers/documents";
import {
	approveAndCompleteRequest,
	openRequest,
} from "#shared/helpers/requests";

describe("pages plugin", () => {
	requires("plugin:pages", "collection:landing-page");

	test("publishes routes across a large request without losing pages between batches", async ({
		lucid,
	}) => {
		const admin = await lucid.admin();
		const collectionKey = "landing-page";
		const prefix = randomUUID();
		const documents = [];
		// oxlint-disable-next-line lucid/comments -- relies on the database bind-parameter limit being exceeded
		// At 50 pages the request's version and document IDs alone fill 100 bindings.
		for (let index = 0; index < 50; index++) {
			const documentId = await createDocument(admin, collectionKey, {
				fields: [
					{ key: "slug", type: "text", value: `${prefix}-${index}` },
					{ key: "path", type: "text", value: null },
					{ key: "parentPage", type: "relation", value: [] },
				],
			});
			documents.push({ collectionKey, documentId, targets: ["production"] });
		}
		const id = await openRequest(admin, "publish", documents, {
			title: "Publish landing pages",
		});
		await approveAndCompleteRequest(admin, id);
		for (const [index, page] of documents.entries()) {
			const published = await readDocument(
				admin,
				collectionKey,
				page.documentId,
				"production",
			);
			expect(published.fields.path).toBe(`/${prefix}-${index}`);
		}
	});

	test("adds its route fields to the collection it manages", async ({
		lucid,
	}) => {
		const admin = await lucid.admin();

		const collection = await admin.request<{
			data: { fields: Array<{ key: string }> };
		}>({ path: "/api/v1/collections/landing-page" });

		expect(collection.status).toBe(200);
		expect(collection.body.data.fields.map((field) => field.key)).toContain(
			"slug",
		);
	});

	test("rejects a document without its route fields as a validation error", async ({
		lucid,
	}) => {
		const admin = await lucid.admin();

		const created = await admin.request<{ status: number }>({
			method: "POST",
			path: "/api/v1/documents/landing-page",
			body: { fields: [{ key: "heading", type: "text", value: "Hello" }] },
		});

		expect(created.status).toBe(400);
	});
});
