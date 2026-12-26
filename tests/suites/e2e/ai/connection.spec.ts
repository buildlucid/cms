import { failTurn, script } from "#harness/client";
import {
	expect,
	requires,
	type Session,
	signInTo,
	test,
} from "#harness/playwright";
import { createChat, createRoutine } from "#shared/helpers/agent";
import { composerIn, sendFromComposer } from "#shared/helpers/agent-pages";

type Server = { url: string; admin: Session; stop(): Promise<void> };

test.describe("connecting to Lucid in the admin", () => {
	requires("runtime:node");
	test.describe.configure({ mode: "serial" });

	let server: Server;

	test.beforeAll(async ({ migrations }) => {
		const database = await migrations.database();
		await database.cli(null, "migrate", "--yes");
		server = await migrations.serve(database, null);
	});

	test.beforeEach(({ context }) => signInTo(context, server));

	test("asks to connect before the agent can be used", async ({ page }) => {
		await page.goto(`${server.url}/admin/agent`);

		await expect(
			page.getByRole("heading", {
				name: "The agent needs a working Lucid connection",
			}),
		).toBeVisible();
	});

	test("connects through Lucid's sign-in and comes back connected", async ({
		page,
	}) => {
		await page.goto(`${server.url}/admin/system/operations`);
		await page
			.getByRole("button", { name: "Connect to Lucid", exact: true })
			.click();

		await page.waitForURL(/\/admin\/system\/operations/);
		await expect(page.getByText("Connected to Lucid").first()).toBeVisible();
		await expect(
			page.getByText("Harness", { exact: true }).first(),
		).toBeVisible();

		await page.goto(`${server.url}/admin/agent`);
		await expect(composerIn(page)).toBeVisible();
	});

	test("hides AI entry points while hosting stays connected", async ({
		page,
	}) => {
		const chat = await createChat(server.admin, { title: "Previous chat" });
		const routine = await createRoutine(server.admin, {
			label: "Weekly checks",
			instructions: "Check the uploads.",
			toolSettings: { lucid_media_analyze: { requiresConfirmation: true } },
		});
		await page.goto(`${server.url}/admin/agent/chats/${chat.id}`);
		await sendFromComposer(
			page,
			script(
				failTurn({
					kind: "http",
					status: 403,
					key: "billing_ai_required",
				}),
			),
		);
		await expect(
			page.getByText("AI isn’t enabled for this organization", { exact: true }),
		).toBeVisible();
		await expect(composerIn(page)).toHaveCount(0);
		await page.goto(`${server.url}/admin/agent`);
		await expect(page).toHaveURL(/\/admin\/?$/);
		await expect(
			page.getByRole("button", { name: "Agent", exact: true }),
		).toHaveCount(0);
		await expect(
			page.locator(
				'a[href^="/admin/agent"], a[href="/admin/system/ai-usage"], a[href="/admin/system/translations"]',
			),
		).toHaveCount(0);
		await expect(composerIn(page)).toHaveCount(0);
		await page.goto(`${server.url}/admin/agent/chats/${chat.id}`);
		await expect(
			page.getByText("Previous chat", { exact: true }).first(),
		).toBeVisible();
		await expect(
			page.getByText("AI isn’t enabled for this organization", { exact: true }),
		).toBeVisible();
		await expect(composerIn(page)).toHaveCount(0);
		await page.goto(`${server.url}/admin/agent/routines`);
		const row = page.getByRole("row").filter({ hasText: "Weekly checks" });
		await row.getByRole("button", { name: "Show options" }).click();
		await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
		const drawer = page.getByRole("dialog", { name: "Edit routine" });
		await drawer.getByRole("textbox", { name: "Name" }).fill("Updated checks");
		const saved = page.waitForResponse(
			(response) =>
				response.url().endsWith(`/agent/routines/${routine.id}`) &&
				response.request().method() === "PATCH",
		);
		await drawer.getByRole("button", { name: "Update", exact: true }).click();
		const response = await saved;
		expect(await response.json()).toMatchObject({
			data: { toolSettings: routine.toolSettings },
		});
		await expect(
			page.getByRole("row").filter({ hasText: "Updated checks" }),
		).toBeVisible();
		await page.goto(`${server.url}/admin/system/ai-usage`);
		await expect(page).toHaveURL(/\/admin\/system\/diagnostics$/);
		await page.goto(`${server.url}/admin/system/operations`);
		await expect(page.getByText("Connected to Lucid").first()).toBeVisible();
		await page.getByRole("button", { name: "Verify now" }).click();
		await expect(
			page.getByRole("button", { name: "Agent", exact: true }),
		).toBeVisible();
	});

	test("disconnects once the admin confirms", async ({ page }) => {
		await page.goto(`${server.url}/admin/system/operations`);
		await expect(page.getByText("Connected to Lucid").first()).toBeVisible();
		await page.getByRole("button", { name: "Show options" }).click();
		await page.getByRole("menuitem", { name: "Disconnect" }).click();
		await page
			.getByRole("alertdialog", { name: "Disconnect from Lucid?" })
			.getByRole("button", { name: "Disconnect" })
			.click();

		await expect(page.getByText("Not connected")).toBeVisible();
	});
});
