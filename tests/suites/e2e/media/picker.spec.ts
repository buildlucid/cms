import { expect, requires, test } from "#harness/playwright";
import { STORY_KEY } from "#shared/config/collections/story";
import { createDocument, readDocument } from "#shared/helpers/documents";
import { files, uploadMedia } from "#shared/helpers/media";
import { uniqueName } from "#shared/helpers/permissions";

test.describe("picking media for a document", () => {
	requires("feature:mediaStorage", `collection:${STORY_KEY}`);

	test("links the media chosen in the picker, and shows it once saved", async ({
		page,
		lucid,
	}) => {
		const admin = await lucid.admin();
		const title = uniqueName("Picked");
		const mediaId = await uploadMedia(admin, { title, file: files.png() });
		const id = await createDocument(admin, STORY_KEY, {
			fields: [{ key: "title", type: "text", value: "Has media" }],
		});

		await page.goto(`/admin/collections/${STORY_KEY}/latest/${id}`);
		await page.getByRole("button", { name: "Select media" }).first().click();
		const picker = page.getByRole("dialog", { name: "Select media" });
		const search = picker.getByRole("textbox", { name: "Search by name" });
		await expect(search).toBeFocused();
		await search.fill(title);
		await search.press("Enter");
		await expect(picker.getByRole("listitem")).toHaveCount(1);
		const item = picker.getByRole("button", { name: title, exact: true });
		await item.press("Space");
		await expect(item).toHaveAttribute("aria-pressed", "true");
		await picker
			.getByRole("button", { name: `Show options for ${title}` })
			.press("Enter");
		await expect(page.getByRole("menu")).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(item).toHaveAttribute("aria-pressed", "true");
		await picker.getByRole("button", { name: "Select", exact: true }).click();
		await expect(picker).toBeHidden();
		const saved = page.waitForResponse(
			(response) =>
				response.request().method() === "POST" &&
				new URL(response.url()).pathname ===
					`/api/v1/documents/${STORY_KEY}/${id}`,
		);
		await page.getByRole("button", { name: "Save", exact: true }).click();
		expect((await saved).status()).toBe(200);

		expect((await readDocument(admin, STORY_KEY, id)).fields.media).toEqual([
			mediaId,
		]);
		await page.reload();
		await expect(page.getByRole("img", { name: title }).first()).toBeVisible();
	});

	test("picks a range in reverse order and follows the item when reordering", async ({
		page,
		lucid,
	}) => {
		const admin = await lucid.admin();
		const prefix = uniqueName("Gallery");
		for (const name of ["Mountain", "Lake", "Forest"]) {
			await uploadMedia(admin, { title: `${prefix} ${name}` });
		}

		await page.goto(`/admin/collections/${STORY_KEY}/latest/create`);
		const field = page.getByRole("group", { name: /media many/i });
		const open = field.getByRole("button", {
			name: "Select media",
			exact: true,
		});
		await open.click();
		const picker = page.getByRole("dialog", { name: "Select media" });
		const search = picker.getByRole("textbox", { name: "Search by name" });
		await search.fill(prefix);
		await search.press("Enter");
		const cards = picker.getByRole("button", {
			name: new RegExp(`^${prefix}`),
		});
		await expect(cards).toHaveCount(3);
		const titles = await cards.allTextContents();

		await cards.last().click();
		await cards.first().click({ modifiers: ["Shift"] });
		await expect(
			picker.getByRole("checkbox", { name: "Select all files on this page" }),
		).toBeChecked();
		await picker.getByRole("button", { name: "Select", exact: true }).click();
		await expect(open).toBeFocused();

		const previews = field.getByRole("button", {
			expanded: false,
			name: /^Preview /,
		});
		await expect(previews).toContainText(titles.toReversed());
		const grips = field.getByRole("button", { name: /Reorder item/ });
		await grips.first().press("ArrowDown");
		await expect(grips.nth(1)).toBeFocused();
		await expect(previews.nth(1)).toContainText(titles.slice(-1));
	});
});
