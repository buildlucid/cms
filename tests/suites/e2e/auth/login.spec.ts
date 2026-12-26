import { expect, type Page, requires, test } from "#harness/playwright";
import { linkToken } from "#shared/helpers/auth";
import { skipPasskeyPrompt, submitLogin } from "#shared/helpers/auth-pages";

const logIn = async (
	page: Page,
	credentials: { username: string; password: string },
) => {
	await submitLogin(page, credentials);
	await skipPasskeyPrompt(page);
};

test.describe("signed-in admin", () => {
	test("opens the admin without being sent to the login page", async ({
		page,
	}) => {
		await page.goto("/admin");
		await page.waitForLoadState("networkidle");

		await expect(page).not.toHaveURL(/login/);
		expect((await page.request.get("/api/v1/account")).status()).toBe(200);
	});
});

test.describe("visitor who is not signed in", () => {
	test.use({ storageState: { cookies: [], origins: [] } });

	test("is sent to the login page", async ({ page }) => {
		await page.goto("/admin");

		await expect(page).toHaveURL(/login/);
		await expect(page.locator('input[type="password"]')).toBeVisible();
	});
});

test.describe("logging in", () => {
	requires("harness:outbox", "auth:password");
	test.use({ storageState: { cookies: [], origins: [] } });

	test("with a password goes back to the page that asked for it", async ({
		lucid,
		page,
	}) => {
		const { credentials } = await lucid.user();

		await page.goto("/admin/account");
		await expect(page).toHaveURL(/\/admin\/login\?redirect=%2Fadmin%2Faccount/);
		await logIn(page, credentials);
		await expect(page).toHaveURL(/\/admin\/account$/);
	});

	test("lets you retry verification without losing your username", async ({
		page,
	}) => {
		await page.route(
			"**/api/v1/captcha",
			(route) => route.fulfill({ status: 503 }),
			{ times: 1 },
		);
		await page.goto("/admin/login");
		const retry = page.getByRole("button", { name: "Try again" });
		await expect(retry).toBeVisible();
		const username = page.getByRole("textbox", { name: "Username or email" });
		await username.fill("editor");
		const settings = page.waitForResponse("**/api/v1/captcha");
		await retry.press("Enter");
		expect((await settings).ok()).toBe(true);
		await expect(retry).toBeHidden();
		await expect(username).toHaveValue("editor");
	});

	test("with a wrong password says so and stays on the login page", async ({
		lucid,
		page,
	}) => {
		const { credentials } = await lucid.user();

		await page.goto("/admin/login");
		await submitLogin(page, { ...credentials, password: "not-the-password" });

		await expect(page.getByRole("alert")).toHaveText(
			"The username/email or password you entered is incorrect.",
		);
		await expect(page).toHaveURL(/\/admin\/login/);
	});

	test("after forgetting the password, with the emailed reset link", async ({
		lucid,
		page,
	}) => {
		const { credentials } = await lucid.user();
		const password = "Harness-browser-password-4!";

		await page.goto("/admin/login");
		await page.getByRole("link", { name: "Forgot password?" }).click();
		await page.getByRole("textbox", { name: "Email" }).fill(credentials.email);
		await page
			.getByRole("button", { name: "Send password reset link" })
			.click();
		const email = await lucid.email({
			to: credentials.email,
			template: "reset-password",
		});

		await page.goto(
			`/admin/reset-password?token=${linkToken(email, "resetLink")}`,
		);
		await page.getByRole("textbox", { name: /^New password/ }).fill(password);
		await page
			.getByRole("textbox", { name: /^Confirm password/ })
			.fill(password);
		await page.getByRole("button", { name: "Reset password" }).click();

		await expect(page).toHaveURL(/\/admin\/login/);
		await logIn(page, { username: credentials.username, password });
		await expect(page).toHaveURL(/\/admin$/);
	});

	test("opens the account only after a required password change", async ({
		lucid,
		page,
	}) => {
		const user = await lucid.user();
		const admin = await lucid.admin();
		const triggered = await admin.request({
			method: "PATCH",
			path: `/api/v1/users/${user.id}`,
			body: { triggerPasswordReset: true },
		});
		expect(triggered.ok).toBe(true);
		await page.goto("/admin/account");
		await submitLogin(page, user.credentials);
		const dialog = page.getByRole("dialog", {
			name: "Password reset required",
		});
		await expect(dialog).toBeVisible();
		const account = page.getByRole("heading", { name: "Account" });
		await expect(account).toHaveCount(0);
		const password = "Harness-browser-password-5!";
		await dialog.locator("#currentPassword").fill(user.credentials.password);
		await dialog.locator("#newPassword").fill(password);
		await dialog.locator("#passwordConfirmation").fill(password);
		await dialog.getByRole("button", { name: "Update", exact: true }).click();
		await expect(account).toBeVisible();
	});
});

test.describe("an expired session", () => {
	requires("harness:outbox");

	test("renews itself while the refresh token lasts, then sends the user to log in", async ({
		lucid,
		pageAs,
	}) => {
		const user = await lucid.user();
		const page = await pageAs(user.session);

		await page.context().clearCookies({ name: "_access" });
		await page.goto("/admin/account");
		await expect(page.getByRole("heading", { name: "Account" })).toBeVisible();
		await expect(page).toHaveURL(/\/admin\/account$/);

		await user.session.request({
			method: "POST",
			path: "/api/v1/account/revoke-refresh-tokens",
		});
		await page.context().clearCookies({ name: "_access" });
		await page.goto("/admin/account");
		await expect(page).toHaveURL(/\/admin\/login/);
	});

	test("renews in two tabs at once without signing either out", async ({
		lucid,
		pageAs,
	}) => {
		const user = await lucid.user();
		const first = await pageAs(user.session);
		const context = first.context();
		const tabs = [first, await context.newPage()];
		const expectAccount = async (tab: Page) => {
			await expect(tab.getByRole("heading", { name: "Account" })).toBeVisible();
			await expect(tab).toHaveURL(/\/admin\/account$/);
		};

		for (const tab of tabs) {
			await context.clearCookies({ name: "_access" });
			await tab.goto("/admin/account");
			await expectAccount(tab);
		}

		await context.clearCookies({ name: "_access" });
		await Promise.all(tabs.map((tab) => tab.reload()));
		for (const tab of tabs) {
			await expectAccount(tab);
		}
	});
});
