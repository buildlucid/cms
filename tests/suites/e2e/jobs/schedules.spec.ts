import type { Job } from "@lucidcms/core/types";
import { expect, type Page, requires, test } from "#harness/playwright";
import { PROBE_SCHEDULES } from "#shared/config/fragments/jobs";
import { cancelJob } from "#shared/helpers/jobs";

const findSchedule = async (
	page: Page,
	field: "Schedule" | "Job key",
	value: string,
) => {
	await page.goto("/admin/system/jobs");
	await page.getByRole("button", { name: "Filter" }).first().click();
	await page.getByRole("button", { name: "Where" }).click();
	await page.getByRole("menuitem", { name: field }).click();
	await page.getByRole("button", { name: "Operator" }).click();
	await page.getByRole("menuitem", { name: "equals" }).click();
	await page.getByRole("textbox", { name: "Value" }).fill(value);
	const row = page
		.getByRole("table")
		.first()
		.getByRole("row")
		.filter({
			has: page.getByRole("cell"),
		});
	await expect(row).toHaveCount(1);
	return row;
};

const showSchedule = async (page: Page, name: string) => {
	const row = await findSchedule(page, "Schedule", name);
	await expect(row).toContainText("harness:scheduled-probe");
	await expect(row.getByRole("cell").nth(1)).toContainText(name);
	return row;
};

const chooseAction = async (
	page: Page,
	row: ReturnType<Page["getByRole"]>,
	action: string,
) => {
	await row.getByRole("button", { name: "Show options" }).click();
	await page.getByRole("menuitem", { name: action }).click();
};

test.describe("job schedules in the admin", () => {
	requires("plugin:harness-jobs");

	test("shows a readable job name and keeps the key in the details", async ({
		page,
	}) => {
		const key = "core:delete-expired-data";
		const row = await findSchedule(page, "Job key", key);
		await expect(row).toContainText("Delete expired data");
		await expect(row).toContainText("Automatic");
		await expect(row).not.toContainText(key);
		await chooseAction(page, row, "Details");

		const drawer = page.getByRole("dialog");
		await expect(drawer).toContainText("Delete expired data");
		await expect(drawer.getByText(key, { exact: true })).toBeVisible();
	});

	test("pauses a schedule and resumes it", async ({ page, lucid }) => {
		const row = await showSchedule(page, "run-once");
		await expect(row.getByRole("cell").first()).toHaveText("Active");

		await chooseAction(page, row, "Pause");
		const pause = page.getByRole("alertdialog", { name: "Pause schedule?" });
		await pause.getByRole("button", { name: "Pause schedule" }).click();
		await expect(pause).toBeHidden();
		await expect(row.getByRole("cell").first()).toHaveText("Paused");

		const admin = await lucid.admin();
		const paused = await admin.request<{ data: { state: string }[] }>({
			path: "/api/v1/jobs/schedules",
			query: { "filter[key]": PROBE_SCHEDULES.runOnce },
		});
		expect(paused.body.data[0]?.state).toBe("paused");

		await chooseAction(page, row, "Resume");
		const resume = page.getByRole("alertdialog", { name: "Resume schedule?" });
		await resume.getByRole("button", { name: "Resume schedule" }).click();
		await expect(resume).toBeHidden();
		await expect(row.getByRole("cell").first()).toHaveText("Active");
	});

	test("runs a schedule early and lists the run", async ({ page, lucid }) => {
		const row = await showSchedule(page, "allow");

		await chooseAction(page, row, "Run now");
		await expect(
			page.getByText("The scheduled job was queued to run now."),
		).toBeVisible();

		await chooseAction(page, row, "Runs");
		const runs = page.getByRole("dialog");
		await expect(
			runs.getByRole("heading", { name: "Schedule runs" }),
		).toBeVisible();
		const run = runs
			.getByRole("row")
			.filter({ hasText: "harness:scheduled-probe" });
		await expect(run.first()).toBeVisible();

		const admin = await lucid.admin();
		const queued = await admin.request<{ data: Job[] }>({
			path: "/api/v1/jobs",
			query: {
				"filter[scheduleKey]": PROBE_SCHEDULES.allow,
				"filter[status]": "queued",
				perPage: 100,
			},
		});
		for (const job of queued.body.data) {
			await cancelJob(lucid, job.jobId);
		}
	});
});
