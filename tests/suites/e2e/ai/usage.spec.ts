import { reply, script } from "#harness/client";
import { expect, requires, test } from "#harness/playwright";
import { createChat, sendMessage } from "#shared/helpers/agent";
import { connectLucid } from "#shared/helpers/ai";

test.describe("AI usage", () => {
	requires("agent:harness", "harness:outbox");

	test("shows the credits Lucid reports and each chat's usage", async ({
		page,
		lucid,
	}) => {
		await connectLucid(lucid);
		const admin = await lucid.admin();
		const title = `Usage chat ${crypto.randomUUID().slice(0, 8)}`;
		const chat = await createChat(admin, { title });
		await sendMessage(admin, chat.id, script(reply("Counted.")));

		await page.goto("/admin/system/ai-usage");
		await expect(page.getByText("Available now")).toBeVisible();
		await expect(
			page.getByRole("row").filter({ hasText: title }),
		).toBeVisible();

		//* The graph's daily values are available without pointing at the canvas.
		await page.getByRole("button", { name: "Metric, Credits" }).click();
		await page.getByRole("menuitem", { name: "AI calls" }).click();
		await page.getByText("Daily values", { exact: true }).press("Enter");
		const daily = page.getByRole("table", { name: /^AI calls by day/ });
		await expect(
			daily
				.getByRole("cell")
				.filter({ hasText: /^[1-9]/ })
				.first(),
		).toBeVisible();
	});
});
