import { expect, requires, test } from "#harness/playwright";
import { RESTRICTED_STORY_KEY } from "#shared/config/collections/restricted-story";
import { STORY_KEY } from "#shared/config/collections/story";
import {
	createDocument,
	readDocument,
	saveDocument,
	titled,
} from "#shared/helpers/documents";

const itinerary = (stops: string[]) => ({
	fields: [
		{ key: "title", type: "text", value: "Itinerary" },
		{
			key: "items",
			type: "repeater",
			groups: stops.map((value, order) => ({
				ref: `day-${order}`,
				order,
				fields: [{ key: "item_title", type: "text", value }],
			})),
		},
	],
});

test.describe("editing a document with only one view", () => {
	requires(`collection:${RESTRICTED_STORY_KEY}`);

	test("shows the current view without a menu", async ({ page, lucid }) => {
		const id = await createDocument(
			await lucid.admin(),
			RESTRICTED_STORY_KEY,
			titled("Itinerary"),
		);
		await page.goto(`/admin/collections/${RESTRICTED_STORY_KEY}/latest/${id}`);
		const heading = page.getByRole("heading", {
			name: "Edit Latest Restricted story",
		});
		await expect(heading).toBeVisible();
		await expect(heading.getByRole("button")).toHaveCount(0);
	});
});

test.describe("editing a document in the builder", () => {
	requires(`collection:${STORY_KEY}`);

	test("reports a rejected draft check and the corrected result without saving", async ({
		page,
		lucid,
	}) => {
		const id = await createDocument(await lucid.admin(), STORY_KEY, {
			fields: [{ key: "title", type: "text", value: "Itinerary" }],
		});
		await page.goto(`/admin/collections/${STORY_KEY}/latest/${id}`);
		const title = page.getByRole("textbox", { name: "Title", exact: true });
		const status = page.locator("header").getByRole("status");
		await title.fill("A".repeat(129));
		await expect(status).toHaveText("Fix errors");
		await expect(title).toHaveAttribute("aria-invalid", "true");
		await title.fill("Shorter title");
		await expect(status).toHaveText("Validated");
		await expect(title).not.toHaveAttribute("aria-invalid", "true");
		await expect(
			page.getByRole("button", { name: "Save", exact: true }),
		).toBeEnabled();
	});

	test("moves between the timeline and the selected version on a narrow screen", async ({
		page,
		lucid,
	}) => {
		const admin = await lucid.admin();
		const id = await createDocument(admin, STORY_KEY, titled("First version"));
		await saveDocument(admin, STORY_KEY, id, titled("Second version"));
		await page.setViewportSize({ width: 320, height: 700 });
		await page.goto(`/admin/collections/${STORY_KEY}/${id}/history`);
		const latest = page.getByRole("button", { name: /^Latest/ });
		await latest.focus();
		await page.keyboard.press("Enter");
		await expect(latest).toHaveAttribute("aria-current", "true");
		const back = page.getByRole("button", { name: "Back to timeline" });
		await expect(back).toBeFocused();
		await expect(
			page.getByRole("heading", { name: "Latest", exact: true }),
		).toBeInViewport();
		await page.keyboard.press("Enter");
		await expect(latest).toBeFocused();
		await expect(latest).toBeInViewport();
	});

	test("formats a paragraph from the keyboard without moving the caret", async ({
		page,
	}) => {
		await page.goto(`/admin/collections/${STORY_KEY}/latest/create`);
		const editor = page.getByRole("textbox", {
			name: "Rich text",
			exact: true,
		});
		await editor.fill("Summer guide");
		await page.keyboard.press("Alt+F10");
		const toolbar = page.getByRole("toolbar", {
			name: "Formatting for Rich text",
		});
		await expect(toolbar.getByRole("button", { name: "Normal" })).toBeFocused();
		await page.keyboard.press("ArrowRight");
		await expect(toolbar.getByRole("button", { name: "Bold" })).toBeFocused();
		await page.keyboard.press("Home");
		await page.keyboard.press("Enter");
		await page
			.getByRole("menuitem", { name: "Heading 2", exact: true })
			.press("Enter");
		await expect(editor).toBeFocused();
		await page.keyboard.type(" to Edinburgh");
		await expect(editor.getByRole("heading", { level: 2 })).toHaveText(
			"Summer guide to Edinburgh",
		);
	});

	test("puts the keyboard in newly added entries and bricks", async ({
		page,
	}) => {
		await page.goto(`/admin/collections/${STORY_KEY}/latest/create`);
		const items = page.getByRole("group", { name: "Items", exact: true });
		await items.getByRole("button", { name: "Add entry" }).press("Enter");
		const title = items.getByRole("textbox", { name: /Item title/i });
		await expect(title).toBeFocused();
		await title.fill("Introduction");

		await page.getByRole("button", { name: "Add brick" }).press("Enter");
		const picker = page.getByRole("dialog", { name: "Add brick" });
		await picker.getByRole("button", { name: "Hero" }).press("Enter");
		await expect(
			page.getByRole("textbox", { name: "Heading", exact: true }),
		).toBeFocused();
		await expect(title).toHaveValue("Introduction");
	});

	test("scrolls a long repeater during a drag and leaves the order alone on Escape", async ({
		page,
		lucid,
	}) => {
		const stops = Array.from({ length: 20 }, (_, index) => `Stop ${index + 1}`);
		const id = await createDocument(
			await lucid.admin(),
			STORY_KEY,
			itinerary(stops),
		);
		await page.setViewportSize({ width: 1024, height: 500 });
		await page.goto(`/admin/collections/${STORY_KEY}/latest/${id}`);
		const items = page.getByRole("group", { name: "Items", exact: true });
		const grips = items.getByRole("button", { name: /^Reorder item/ });
		const first = items.getByRole("button", { name: /^#\d+.*Stop 1\b/ });
		const start = await grips.first().evaluate((grip) => {
			grip.scrollIntoView({ block: "center", behavior: "instant" });
			const rect = grip.getBoundingClientRect();
			return {
				x: rect.left + rect.width / 2,
				y: rect.top + rect.height / 2,
				scroll: window.scrollY,
			};
		});

		await page.mouse.move(start.x, start.y);
		await page.mouse.down();
		await page.mouse.move(start.x, 480, { steps: 10 });
		await expect
			.poll(() => page.evaluate(() => window.scrollY))
			.toBeGreaterThan(start.scroll + 150);
		await page.mouse.move(start.x, 250, { steps: 5 });
		await page.keyboard.press("Escape");
		await page.mouse.up();
		await expect(first).toHaveAccessibleName(/^#1.*Stop 1\b/);

		await grips
			.first()
			.evaluate((el) =>
				el.scrollIntoView({ block: "center", behavior: "instant" }),
			);
		await grips.first().dragTo(grips.nth(2));
		await expect(first).toHaveAccessibleName(/^#3.*Stop 1\b/);
	});

	test("keeps focus in a repeater after moving and deleting items", async ({
		page,
		lucid,
	}) => {
		const id = await createDocument(
			await lucid.admin(),
			STORY_KEY,
			itinerary(["Arrival", "Tour", "Dinner"]),
		);
		await page.setViewportSize({ width: 375, height: 812 });
		await page.goto(`/admin/collections/${STORY_KEY}/latest/${id}`);
		const items = page.getByRole("group", { name: "Items", exact: true });
		const grips = items.getByRole("button", { name: /^Reorder item/ });
		const arrival = items.getByRole("button", { name: /^#\d+.*Arrival/ });

		await grips.first().click();
		await page.getByRole("button", { name: "Move down" }).click();
		await expect(grips.nth(1)).toBeFocused();
		await expect(arrival).toHaveAccessibleName(/#2.*Arrival/);
		await page.keyboard.press("ArrowDown");
		await expect(grips.last()).toBeFocused();
		await expect(arrival).toHaveAccessibleName(/#3.*Arrival/);
		await expect(arrival).toHaveAttribute("aria-expanded", "false");

		const remove = items.getByRole("button", { name: "Delete “Arrival”" });
		await remove.press("Enter");
		const dialog = page.getByRole("dialog", { name: "Delete “Arrival”" });
		await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
		await page.keyboard.press("Escape");
		await expect(remove).toBeFocused();

		await remove.press("Enter");
		await dialog.getByRole("button", { name: "Delete", exact: true }).click();
		await expect(
			items.getByRole("button", { name: /^#2.*Dinner/ }),
		).toBeFocused();
	});

	test("saves and publishes edits to a field and a brick, and shows them after a reload", async ({
		page,
		lucid,
	}) => {
		const admin = await lucid.admin();
		const id = await createDocument(admin, STORY_KEY, {
			fields: [
				{ key: "title", type: "text", value: "Before" },
				{ key: "checkbox", type: "checkbox", value: true },
			],
			bricks: [
				{
					ref: "hero",
					key: "story-hero",
					order: 0,
					type: "builder",
					fields: [{ key: "heading", type: "text", value: "Old heading" }],
				},
			],
		});
		const title = page.locator('input[name="title"]');
		const heading = page.locator('input[name="heading"]');
		const hero = page.getByRole("button", { name: "Hero", exact: true });
		const save = page.getByRole("button", { name: "Save", exact: true });
		/** Resolves when the CMS has answered a change to this story. */
		const answered = (path: string) =>
			page.waitForResponse(
				(response) =>
					response.request().method() === "POST" &&
					new URL(response.url()).pathname ===
						`/api/v1/documents/${STORY_KEY}/${id}${path}`,
			);

		await page.goto(`/admin/collections/${STORY_KEY}/latest/${id}`);
		await expect(title).toHaveValue("Before");
		await title.fill("After");
		const checkbox = page.getByRole("checkbox", {
			name: "Checkbox",
			exact: true,
		});
		await expect(checkbox).toBeChecked();
		await checkbox.press("Space");
		await expect(checkbox).toHaveAccessibleDescription("No");
		const start = page.getByRole("slider", { name: /Range start value/i });
		const end = page.getByRole("slider", { name: /Range end value/i });
		await start.press("ArrowRight");
		await end.press("ArrowLeft");
		await expect(start).toHaveValue("26");
		await expect(end).toHaveValue("74");
		await hero.click();
		await heading.fill("New heading");

		const saved = answered("");
		await save.click();
		const savedResponse = await saved;
		expect(savedResponse.status(), await savedResponse.text()).toBe(200);

		const published = answered("/publish");
		await page.getByRole("button", { name: "Publish options" }).click();
		await page.getByRole("menuitem", { name: "Publish to Staging" }).click();
		await page
			.getByRole("dialog", { name: "Publish to Staging" })
			.getByRole("button", { name: "Publish now" })
			.click();
		const publishedResponse = await published;
		expect(publishedResponse.status(), await publishedResponse.text()).toBe(
			204,
		);

		for (const version of ["latest", "staging"]) {
			expect(await readDocument(admin, STORY_KEY, id, version)).toMatchObject({
				fields: { title: "After", checkbox: false, range: [26, 74] },
				bricks: [{ key: "story-hero", fields: { heading: "New heading" } }],
			});
		}

		await page.reload();
		await expect(title).toHaveValue("After");
		await expect(checkbox).not.toBeChecked();
		await hero.click();
		await expect(heading).toHaveValue("New heading");
	});
});
