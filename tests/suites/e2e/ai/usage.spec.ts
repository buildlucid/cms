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

		const filters = page.getByRole("button", { name: "Filters", exact: true });
		await filters.click();
		await page
			.getByRole("button", { name: "Feature, All", exact: true })
			.click();
		await page
			.getByRole("menuitem", { name: "Agent chat", exact: true })
			.click();
		await filters.click();
		await expect(
			page.getByText("Agent chat", { exact: true }).first(),
		).toBeVisible();
		await page
			.getByRole("button", { name: "Date range, Last 14 days" })
			.click();
		await page.getByRole("menuitem", { name: "Custom dates" }).click();
		await page.locator("#ai-usage-chart-start-date").fill("");
		await expect(
			page.getByText("Choose a start and end date to see usage."),
		).toBeVisible();
		await page
			.getByRole("button", { name: "Reset filters", exact: true })
			.click();
		await expect(
			page.getByRole("button", { name: "Date range, Last 14 days" }),
		).toBeVisible();
		await expect(filters).toBeFocused();
		const metrics = page.getByRole("group", { name: "Metric" });
		const calls = metrics.getByRole("button", { name: /^AI calls/ });
		await calls.press("Enter");
		await expect(calls).toHaveAttribute("aria-pressed", "true");
		await expect(
			page.getByRole("img", { name: /^AI calls by day/ }),
		).toBeVisible();
		await page.getByText("Daily values").press("Enter");
		const daily = page.getByRole("table", { name: /^AI calls by day/ });
		await expect(
			daily
				.getByRole("cell")
				.filter({ hasText: /^[1-9]/ })
				.first(),
		).toBeVisible();
		await metrics.getByRole("button", { name: /^Total tokens/ }).click();
		await expect(
			page.getByRole("table", { name: /^Total tokens by day/ }),
		).toBeVisible();
	});
});
