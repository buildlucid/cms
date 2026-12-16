import { describe, expect, requires, test } from "#harness/vitest";
import { uploadMedia } from "#shared/helpers/media";

describe("media text in locales", () => {
	requires("feature:mediaStorage");

	test("sorts by title and counts each file once across matching translations", async ({
		lucid,
	}) => {
		const admin = await lucid.admin();
		const paris = await uploadMedia(admin, { title: "Paris in winter" });
		const autumn = await uploadMedia(admin, { title: "Autumn" });
		if (lucid.capabilities.includes("locale:fr")) {
			const translated = await admin.request({
				method: "PATCH",
				path: `/api/v1/media/${paris}`,
				body: { title: [{ localeCode: "fr", value: "Paris en hiver" }] },
			});
			expect(translated.status).toBe(204);
		}

		const list = async (query: Record<string, string>) => {
			const response = await admin.request<{
				data: Array<{ id: number }>;
				pagination: { total: number };
			}>({
				path: "/api/v1/media",
				query: { "filter[id:in]": [paris, autumn], ...query },
			});
			expect(response.status).toBe(200);
			expect(response.body.pagination.total).toBe(response.body.data.length);
			return response.body.data.map((item) => item.id);
		};

		expect(await list({ sort: "title" })).toEqual([autumn, paris]);
		expect(await list({ "filter[title]": "Paris" })).toEqual([paris]);
		expect(
			await list({
				"filter[or][0][title]": "winter",
				"filter[or][1][title]": "hiver",
			}),
		).toEqual([paris]);
	});

	test("refuses a title in a locale the CMS doesn't have", async ({
		lucid,
	}) => {
		const admin = await lucid.admin();
		const id = await uploadMedia(admin, { title: "Kept" });

		const updated = await admin.request({
			method: "PATCH",
			path: `/api/v1/media/${id}`,
			body: { title: [{ localeCode: "xx-missing", value: "Refused" }] },
		});
		const stored = await admin.request({ path: `/api/v1/media/${id}` });

		expect(updated.status).toBe(400);
		expect(JSON.stringify(stored.body)).not.toContain("Refused");
	});
});
