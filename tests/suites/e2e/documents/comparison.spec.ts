import { expect, requires, test } from "#harness/playwright";
import { openCreateRequest } from "#shared/helpers/requests";

const GUIDE = "guide";

test.describe("side by side", () => {
	requires(`collection:${GUIDE}`, "locale:fr");

	test("a new document's translation opens beside its source text, the only version to compare with", async ({
		page,
		lucid,
	}) => {
		const created = await openCreateRequest(await lucid.admin(), GUIDE, {
			fields: [],
		});
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto(
			`/admin/requests/${created.requestId}/content/${GUIDE}/${created.id}`,
		);
		const views = page.getByRole("tablist", { name: "Beside the fields" });

		await expect(
			views.getByRole("tab", { name: "Nothing to compare with yet" }),
		).toBeDisabled();

		await page.getByRole("button", { name: /^Locale:/ }).click();
		await page.getByRole("menuitem", { name: "French (fr)" }).click();
		await views.getByRole("tab", { name: /^Compare versions/ }).click();
		await expect(page.getByText("Source: English")).toBeVisible();
	});
});
