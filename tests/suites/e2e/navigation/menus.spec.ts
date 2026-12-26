import { expect, test } from "#harness/playwright";

test("keyboard navigation can skip the sidebar without changing the current page", async ({
	page,
}) => {
	await page.goto("/admin/users");
	const main = page.getByRole("main");
	await expect(
		main.getByRole("heading", { name: "User accounts" }),
	).toBeVisible();
	await page.keyboard.press("Tab");
	const skip = page.getByRole("link", { name: "Skip to content" });
	await expect(skip).toBeFocused();
	await expect(skip).toBeInViewport();
	await page.keyboard.press("Enter");
	await expect(main).toBeFocused();
	await page.keyboard.press("Tab");
	await expect(main.locator(":focus")).toBeVisible();
	await expect(page).toHaveURL(/\/admin\/users$/);
});

test("Enter in a row menu opens only the selected drawer and returns focus on Escape", async ({
	page,
}) => {
	await page.goto("/admin/users");
	const row = page.getByRole("row").filter({ hasText: "Harness Admin" });
	const trigger = row.getByRole("button", { name: /Show options for row/ });
	await trigger.press("Enter");
	await expect(
		page.getByRole("menuitem", { name: "Details", exact: true }),
	).toBeFocused();
	await page.keyboard.press("ArrowDown");
	await expect(page.getByRole("menuitem", { name: "Logins" })).toBeFocused();
	await page.keyboard.press("Enter");
	const logins = page.getByRole("dialog", { name: "User logins" });
	await expect(logins).toBeVisible();
	await expect(logins.getByRole("textbox").first()).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(trigger).toBeFocused();
});

test("the account submenu stays open off the menu and returns focus to its trigger", async ({
	page,
}) => {
	await page.goto("/admin");
	await page
		.getByRole("button", { name: "Account, Harness Admin", exact: true })
		.click();
	const language = page.getByRole("menuitem", { name: /^Language/ });
	const panels = page.locator("[data-menu-sub-content]:visible");
	const appearance = page.getByRole("menuitem", { name: /^Appearance/ });
	const light = page.getByRole("menuitemradio", { name: "Light" });
	await language.hover();
	await expect(panels).toHaveCount(1);
	await appearance.hover();
	await expect(light).toBeVisible();
	await expect(panels).toHaveCount(1);
	await language.hover();
	await expect(light).toBeHidden();
	await expect(panels).toHaveCount(1);
	await page.getByRole("menuitem", { name: "Log out" }).hover();
	await expect(panels).toHaveCount(0);
	await appearance.hover();
	await expect(light).toBeVisible();
	await page.mouse.move(0, 0);
	await expect(appearance).toBeFocused();
	await expect(light).toBeVisible();

	await page.keyboard.press("ArrowRight");
	await page.keyboard.press("ArrowDown");
	await expect(light).toBeFocused();
	await page.keyboard.press("ArrowLeft");
	await expect(appearance).toBeFocused();
	await expect(light).toBeHidden();
	await page.keyboard.press("ArrowDown");
	await expect(
		page.getByRole("menuitem", { name: /^Language/ }),
	).toHaveAttribute("aria-expanded", "true");
	await page.keyboard.press("ArrowDown");
	await expect(page.getByRole("menuitem", { name: "Log out" })).toBeFocused();
	await page.keyboard.press("ArrowUp");
	await expect(language).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(panels).toHaveCount(0);
	await expect(language).toBeHidden();
});

test("tabbing out of a sidebar menu follows the trigger’s position on the page", async ({
	page,
}) => {
	await page.goto("/admin");
	await page.getByRole("button", { name: "Collapse sidebar" }).click();
	const rail = page.getByRole("navigation", { name: "Main navigation" });
	const collections = rail.getByRole("button", { name: "Collections" });
	const menu = page.getByRole("menu", { name: "Collections" });

	await collections.press("ArrowUp");
	await expect(menu.getByRole("menuitem").last()).toBeFocused();
	await page.keyboard.press("Shift+Tab");
	await expect(menu).toBeHidden();
	await expect(rail.getByRole("button", { name: /^Review/ })).toBeFocused();

	await collections.press("Tab");
	const next = await page.evaluateHandle(() => document.activeElement);
	await collections.press("Enter");
	await expect(menu.getByRole("menuitem").first()).toBeFocused();
	await page.keyboard.press("Tab");
	await expect(menu).toBeHidden();
	await expect
		.poll(() => next.evaluate((element) => element === document.activeElement))
		.toBe(true);
});

test("hovering across collapsed sidebar groups previews one menu without moving keyboard focus", async ({
	page,
}) => {
	await page.goto("/admin");
	await page.getByRole("button", { name: "Collapse sidebar" }).click();
	const rail = page.getByRole("navigation", { name: "Main navigation" });
	const toggle = page.getByRole("button", { name: "Open sidebar" });
	await toggle.focus();
	await rail.getByRole("button", { name: "Collections" }).hover();
	await expect(page.getByRole("menu", { name: "Collections" })).toBeVisible();
	await rail.getByRole("button", { name: "System" }).hover();
	const jobs = page.getByRole("menuitem", { name: "Jobs" });
	await expect(jobs).toBeVisible();
	await expect(page.getByRole("menu")).toHaveCount(1);
	await expect(toggle).toBeFocused();
	await jobs.hover();
	await expect(jobs).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(page.getByRole("menu")).toHaveCount(0);

	await rail.getByRole("button", { name: "Collections" }).hover();
	const last = page
		.getByRole("menu", { name: "Collections" })
		.getByRole("menuitem")
		.last();
	const target = await last.evaluate((link) => {
		const rect = link.getBoundingClientRect();
		return { x: rect.x + 16, y: rect.y + rect.height / 2 };
	});
	await page.mouse.move(target.x, target.y, { steps: 16 });
	await expect(last).toBeFocused();
});
