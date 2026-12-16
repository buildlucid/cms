import { expect, type Page, requires, test } from "#harness/playwright";
import {
	createFolder,
	fetchCdn,
	files,
	getMedia,
	uploadMedia,
} from "#shared/helpers/media";
import { uniqueName } from "#shared/helpers/permissions";

/** A file for the browser's file picker. */
const asPickedFile = (file: {
	name: string;
	mimeType: string;
	bytes: Uint8Array;
}) => ({
	name: file.name,
	mimeType: file.mimeType,
	buffer: Buffer.from(file.bytes),
});

/** The card in the media list for the media with this title. */
const cardOf = (page: Page, title: string) =>
	page
		.getByRole("listitem")
		.filter({ has: page.getByRole("heading", { name: title, exact: true }) });

/**
 * Resolves once a card's preview has loaded, rather than showing a broken image. The preview is
 * named by its alt text, or its title without one.
 */
const expectPreviewLoaded = async (page: Page, title: string) => {
	const preview = cardOf(page, title).getByRole("img", { name: /./ });
	await expect(preview).toBeVisible();
	await expect
		.poll(() =>
			preview.evaluate((element: HTMLImageElement) => element.naturalWidth),
		)
		.toBeGreaterThan(0);
};

/** Opens the options menu on the media card with this title. */
const openOptions = async (page: Page, title: string) => {
	await cardOf(page, title)
		.getByRole("button", { name: "Show options" })
		.click();
};

test.describe("the media library", () => {
	requires("feature:mediaStorage");

	test("uploads an image, and replaces its file and alt text", async ({
		page,
		lucid,
	}) => {
		const admin = await lucid.admin();
		const title = uniqueName("Uploaded");
		const original = files.png({ width: 10, height: 8 });
		const replacement = files.png({ width: 6, height: 6, shade: 200 });

		await page.goto("/admin/media");
		const create = page.getByRole("button", { name: "Create" });
		await create.press("Enter");
		await page.getByRole("menuitem", { name: "Upload media" }).press("Enter");
		const upload = page.getByRole("dialog", { name: "Upload media" });
		const choose = upload.getByRole("button", { name: "Choose file" });
		const close = upload.getByRole("button", { name: "Close", exact: true });
		await expect(choose).toBeFocused();
		await page.keyboard.press("Shift+Tab");
		await expect(close.first()).toBeFocused();
		const first = upload.locator("[data-drawer-header] button").first();
		await first.press("Shift+Tab");
		await expect(close.last()).toBeFocused();
		await page.keyboard.press("Tab");
		await expect(first).toBeFocused();
		await upload
			.locator('input[type="file"]')
			.setInputFiles(asPickedFile(original));
		await upload.getByRole("textbox", { name: "Name" }).fill(title);
		const created = page.waitForResponse(
			(response) =>
				response.request().method() === "POST" &&
				new URL(response.url()).pathname === "/api/v1/media",
		);
		await upload.getByRole("button", { name: "Upload" }).click();
		const createdResponse = await created;
		expect(createdResponse.status(), await createdResponse.text()).toBe(201);
		const { data } = (await createdResponse.json()) as { data: { id: number } };
		await expect(upload).toBeHidden();
		await expect(create).toBeFocused();
		await expectPreviewLoaded(page, title);

		await page.getByRole("heading", { name: title, exact: true }).click();
		const edit = page.getByRole("dialog", { name: "Update media" });
		await edit.getByRole("textbox", { name: "Alt text" }).fill("A gray square");
		const replace = edit.getByRole("button", { name: "Replace file" });
		const cancelled = page.waitForEvent("filechooser");
		await replace.click();
		await (await cancelled).setFiles([]);
		await expect(
			edit.getByRole("button", { name: "Crop", exact: true }),
		).toBeVisible();

		const chooser = page.waitForEvent("filechooser");
		await replace.click();
		await (await chooser).setFiles(asPickedFile(replacement));
		const updated = page.waitForResponse(
			(response) =>
				response.request().method() === "PATCH" &&
				new URL(response.url()).pathname === `/api/v1/media/${data.id}`,
		);
		await edit.getByRole("button", { name: "Update" }).click();
		expect((await updated).status()).toBe(204);

		const media = await getMedia(admin, data.id);
		expect(media.meta.fileSize).toBe(replacement.bytes.byteLength);
		expect(JSON.stringify(media)).toContain("A gray square");
		await expectPreviewLoaded(page, title);
	});

	test("sizes a square crop from the keyboard and saves the cropped image", async ({
		page,
		lucid,
	}) => {
		const admin = await lucid.admin();
		const title = uniqueName("Cover");
		const id = await uploadMedia(admin, {
			title,
			file: files.png({ width: 160, height: 120 }),
		});
		await page.goto("/admin/media");
		await page.getByRole("button", { name: title, exact: true }).press("Enter");
		const edit = page.getByRole("dialog", { name: "Update media" });
		await edit
			.getByRole("button", { name: "Crop", exact: true })
			.press("Enter");
		const crop = page.getByRole("dialog", { name: "Crop image" });
		const square = crop.getByRole("button", { name: "Square" });
		await expect(square).toBeEnabled();
		await square.press("Enter");
		await expect(square).toHaveAttribute("aria-pressed", "true");
		await crop
			.getByRole("button", { name: "Crop size and position" })
			.press("Enter");
		await crop.getByRole("spinbutton", { name: "Width (%)" }).fill("25");
		await page.keyboard.press("Tab");
		await crop.getByRole("button", { name: "Apply crop" }).press("Enter");
		await expect(crop).toBeHidden();
		await edit
			.getByRole("button", { name: "Update", exact: true })
			.press("Enter");
		await expect(edit).toBeHidden();
		expect((await getMedia(admin, id)).meta).toMatchObject({
			width: 40,
			height: 40,
		});
	});

	test("selects ranges and sweeps through files when there is no folder to move to", async ({
		page,
		lucid,
	}) => {
		const admin = await lucid.admin();
		const folderId = await createFolder(admin, uniqueName("Selection"));
		for (const title of ["One", "Two", "Three", "Four"]) {
			await uploadMedia(admin, { title, folderId });
		}

		await page.goto(`/admin/media/${folderId}`);
		const cards = page.locator("[data-media-card]");
		await expect(cards).toHaveCount(4);
		const checkbox = (index: number) => cards.nth(index).getByRole("checkbox");
		const all = page.getByRole("checkbox", {
			name: "Select all files on this page",
		});

		await checkbox(3).press("Space");
		await cards
			.first()
			.locator("[data-media-select]")
			.click({ modifiers: ["Shift"] });
		await expect(all).toBeChecked();
		await page.getByRole("button", { name: "Clear selection" }).click();

		await cards.first().dragTo(cards.nth(1));
		await expect(checkbox(0)).toBeChecked();
		await expect(checkbox(1)).toBeChecked();
		await expect(checkbox(2)).not.toBeChecked();
		await expect(all).toHaveJSProperty("indeterminate", true);
		await checkbox(3).press("Shift+Space");
		await expect(all).toBeChecked();
		await expect(page.getByRole("dialog")).toHaveCount(0);
	});

	test("moves a card into a nested folder and navigates back to its parent", async ({
		page,
		lucid,
	}) => {
		const admin = await lucid.admin();
		const parentTitle = uniqueName("Parent");
		const parent = await createFolder(admin, parentTitle);
		const childTitle = uniqueName("Child");
		const child = await createFolder(admin, childTitle, parent);
		const title = uniqueName("Move");
		const id = await uploadMedia(admin, {
			title,
			folderId: parent,
			file: files.png(),
		});

		await page.goto(`/admin/media/${parent}`);
		await expect(
			page.getByText("1 folder · 1 file", { exact: true }),
		).toBeVisible();
		const destination = page.getByRole("button", {
			name: new RegExp(`^${childTitle} `),
		});
		await cardOf(page, title).getByRole("checkbox").press("Space");
		await expect(page.getByText("1 selected", { exact: true })).toBeVisible();
		await cardOf(page, title).dragTo(destination);
		const move = page.getByRole("alertdialog", {
			name: "Move file",
		});
		await expect(move).toContainText(childTitle);
		await move.getByRole("button", { name: "Move", exact: true }).click();
		await expect(move).toBeHidden();
		await expect(cardOf(page, title)).toBeHidden();
		expect((await getMedia(admin, id)).folderId).toBe(child);
		await expect(page.getByText("1 selected", { exact: true })).toBeHidden();

		await destination.click();
		await expect(
			page.getByRole("heading", { name: childTitle, exact: true }),
		).toBeVisible();
		await expect(cardOf(page, title)).toBeVisible();
		await expect(
			page.getByText("0 folders · 1 file", { exact: true }),
		).toBeVisible();
		await page.getByRole("link", { name: "Back", exact: true }).click();
		await expect(
			page.getByRole("heading", { name: parentTitle, exact: true }),
		).toBeVisible();
	});

	test("forgets the choice to delete folder contents when cancelling", async ({
		page,
		lucid,
	}) => {
		const admin = await lucid.admin();
		const parent = await createFolder(admin, uniqueName("Parent"));
		const child = await createFolder(admin, uniqueName("Child"), parent);
		const title = uniqueName("Keep");
		const id = await uploadMedia(admin, { title, folderId: child });
		await page.goto(`/admin/media/${parent}`);
		await page
			.getByRole("checkbox", { name: "Select all folders", exact: true })
			.press("Space");
		const remove = page.getByRole("button", { name: "Delete", exact: true });
		const modal = page.getByRole("alertdialog");
		const contents = modal.getByRole("checkbox", {
			name: "Also delete the files inside",
		});
		await remove.click();
		await contents.press("Space");
		await expect(contents).toBeChecked();
		await page.keyboard.press("Escape");
		await expect(modal).toBeHidden();

		await remove.click();
		await expect(contents).not.toBeChecked();
		await modal.getByRole("button", { name: "Delete", exact: true }).click();
		await expect(modal).toBeHidden();
		expect((await getMedia(admin, id)).folderId).toBeNull();
		await page.goto("/admin/media");
		await expect(cardOf(page, title)).toBeVisible();
	});

	test("bins media, still previews it in the bin, and restores it", async ({
		page,
		lucid,
	}) => {
		const admin = await lucid.admin();
		const title = uniqueName("Binned");
		const id = await uploadMedia(admin, { title, file: files.png() });
		const { url } = await getMedia(admin, id);

		await page.goto("/admin/media");
		await openOptions(page, title);
		await page.getByRole("menuitem", { name: "Delete" }).click();
		const confirmation = page.getByRole("alertdialog", {
			name: "Delete media",
		});
		await expect(
			confirmation.getByRole("button", { name: "Cancel" }),
		).toBeFocused();
		await confirmation.getByRole("button", { name: "Delete" }).click();
		await expect(
			page.getByRole("heading", { name: title, exact: true }),
		).toBeHidden();
		await expect(
			page.getByRole("button", { name: "Refresh", exact: true }),
		).toBeFocused();
		await expect
			.poll(async () => (await fetchCdn(lucid.session(), url)).status)
			.toBe(404);

		await page.getByRole("button", { name: "Show deleted" }).click();
		await expectPreviewLoaded(page, title);
		await openOptions(page, title);
		await page.getByRole("menuitem", { name: "Restore" }).click();
		const confirm = page.getByRole("alertdialog");
		await confirm.getByRole("button", { name: "Restore" }).click();
		await expect
			.poll(async () => (await fetchCdn(lucid.session(), url)).status)
			.toBe(200);

		await page.getByRole("button", { name: "Hide deleted" }).click();
		await expectPreviewLoaded(page, title);
	});
});
