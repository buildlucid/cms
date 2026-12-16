import { expect, test } from "#harness/playwright";

test("a failed startup request can be retried on the requested page", async ({
	page,
}) => {
	await page.route(
		"**/api/v1/locales",
		(route) => route.fulfill({ status: 404 }),
		{ times: 1 },
	);
	await page.goto("/admin/users");
	await expect(
		page.getByRole("heading", { level: 1, name: "Unable to load the admin" }),
	).toBeVisible();
	await page.getByRole("button", { name: "Try again" }).click();
	await expect(
		page.getByRole("heading", { level: 1, name: "User accounts" }),
	).toBeVisible();
	await expect(page).toHaveURL(/\/admin\/users$/);
});
