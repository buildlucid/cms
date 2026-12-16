import { expect, requires, test } from "#harness/playwright";
import { STORY_KEY } from "#shared/config/collections/story";
import { createDocument, titled } from "#shared/helpers/documents";
import { uploadMedia } from "#shared/helpers/media";
import { uniqueName } from "#shared/helpers/permissions";

test.describe("document listings", () => {
	requires(`collection:${STORY_KEY}`);

	test.describe("custom columns", () => {
		requires("feature:mediaStorage");

		test("shows zero and the linked file name alongside the title", async ({
			page,
			lucid,
		}) => {
			const admin = await lucid.admin();
			const title = uniqueName("Free guide");
			const file = uniqueName("Cover");
			const id = await uploadMedia(admin, { title: file });
			await createDocument(admin, STORY_KEY, {
				fields: [
					{ key: "title", type: "text", value: title },
					{ key: "number", type: "number", value: 0 },
					{ key: "media", type: "media", value: [id] },
				],
			});

			await page.goto(`/admin/collections/${STORY_KEY}`);
			const row = page.getByRole("row").filter({ hasText: title });
			await expect(
				row.getByRole("cell", { name: "0", exact: true }),
			).toBeVisible();
			await expect(
				row.getByRole("cell", { name: file, exact: true }),
			).toBeVisible();
		});
	});

	test("keyboard navigation goes from view actions to columns in display order", async ({
		page,
		lucid,
	}) => {
		const admin = await lucid.admin();
		const title = uniqueName("Column visibility");
		await createDocument(admin, STORY_KEY, titled(title));
		await page.goto(`/admin/collections/${STORY_KEY}`);
		const columns = page.getByRole("button", {
			name: "Toggle column visibility",
		});
		await columns.press("Enter");
		await expect(page.getByRole("menuitem", { name: "Refresh" })).toBeFocused();
		await page.keyboard.press("ArrowDown");
		const toggle = page.getByRole("menuitemcheckbox", { name: "Title" });
		await expect(toggle).toBeFocused();
		const cell = page.getByRole("cell", { name: title });
		await expect(cell).toBeVisible();
		await page.keyboard.press("Space");
		await expect(toggle).not.toBeChecked();
		await expect(cell).toBeHidden();
		await page.keyboard.press("Space");
		await expect(cell).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(columns).toBeFocused();
	});

	test("the pinned row menu keeps its place and returns focus on a narrow screen", async ({
		page,
		lucid,
	}) => {
		const admin = await lucid.admin();
		const title = uniqueName("Row menu");
		await createDocument(admin, STORY_KEY, titled(title));
		await page.setViewportSize({ width: 375, height: 812 });
		await page.goto(`/admin/collections/${STORY_KEY}`);
		const row = page.getByRole("row").filter({ hasText: title });
		const trigger = row.getByRole("button", { name: /Show options for row/ });
		await trigger.focus();
		await page.keyboard.press("Enter");
		await expect(
			page.getByRole("menuitem", { name: "Edit Story" }),
		).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(trigger).toBeFocused();
		await expect(row.getByRole("cell").first()).toBeInViewport({ ratio: 1 });
	});

	test("keeps keyboard focus in the list when a filter or empty result disappears", async ({
		page,
	}) => {
		await page.goto(`/admin/collections/${STORY_KEY}`);
		const filter = page.getByRole("button", { name: "Filter", exact: true });
		const fields = page.getByRole("button", { name: "Where, Select a field" });
		const remove = page.getByRole("button", { name: "Remove filter" });

		await filter.press("Enter");
		await page.getByRole("button", { name: "Add OR group" }).press("Enter");
		await expect(fields.nth(1)).toBeFocused();
		await remove.nth(1).press("Enter");
		await expect(fields.first()).toBeFocused();
		await remove.first().press("Enter");
		await expect(filter).toBeFocused();

		const search = page.getByRole("textbox", { name: "Search by title" });
		await search.fill(uniqueName("Missing"));
		await page.getByRole("button", { name: "Reset filters" }).press("Enter");
		await expect(search).toHaveValue("");
		await expect(filter).toBeFocused();
	});

	test("search and the filter builder edit the same title condition across reloads", async ({
		page,
		lucid,
	}) => {
		const admin = await lucid.admin();
		const title = uniqueName("Travel");
		await createDocument(admin, STORY_KEY, titled(title));
		await createDocument(admin, STORY_KEY, titled(`${title} guide`));

		await page.goto(`/admin/collections/${STORY_KEY}?page=2`);
		const search = page.getByRole("textbox", { name: "Search by title" });
		const filter = page.getByRole("button", { name: "Filter", exact: true });
		await filter.click();
		await search.fill(title);
		const matches = page.getByRole("row").filter({ hasText: title });
		await expect(matches).toHaveCount(2);
		await expect(
			page.getByRole("button", { name: "Where, Title", exact: true }),
		).toHaveCount(1);
		await expect(page.getByRole("textbox", { name: "Value" })).toHaveValue(
			title,
		);

		await page.reload();
		await expect(search).toHaveValue(title);
		await filter.click();
		await expect(page.getByRole("textbox", { name: "Value" })).toHaveValue(
			title,
		);
		await page.getByRole("button", { name: "Operator" }).click();
		await page.getByRole("menuitem", { name: "equals", exact: true }).click();
		await expect(matches).toHaveCount(1);
		await expect(
			matches.getByRole("cell", { name: title, exact: true }),
		).toBeVisible();
		await filter.click();
		const reset = page.getByRole("button", { name: "Reset 1 active filter" });
		await expect(reset).toHaveText("1");
		await expect(filter).toHaveAccessibleDescription("1 active filter");
		await expect(search).not.toBeEditable();
		await search.click();
		await expect(page.getByRole("textbox", { name: "Value" })).toHaveValue(
			title,
		);
		await reset.press("Enter");
		await expect(reset).toBeHidden();
		await expect(filter).toBeFocused();
		await expect(search).toBeEditable();
		await expect(search).toHaveValue("");
	});
});
