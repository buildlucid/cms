import { describe, expect, type Lucid, requires, test } from "#harness/vitest";
import {
	HARNESS_JOB_ROUTES,
	type NextRunReport,
	PROBE_SCHEDULES,
} from "#shared/config/fragments/jobs";
import { enqueueProbe, resetScheduler, uniqueTag } from "#shared/helpers/jobs";

/** How long after a job is sent core resends it if it hasn't started. See core's `maintenance.ts`. */
const STALE_DISPATCH_MS = 10 * 60_000;

/** Reads when the scheduler next has work after `at`, and what each schedule hint answered. */
const readNextRun = async (lucid: Lucid, at: Date) => {
	const admin = await lucid.admin();
	const response = await admin.request<{ data: NextRunReport }>({
		method: "POST",
		path: HARNESS_JOB_ROUTES.nextRun,
		body: { scheduledAt: at.toISOString() },
	});
	expect(response.status).toBe(200);
	return response.body.data;
};

/** Pauses every schedule but `except`, straight into the database, as the API rate-limits pausing each one. */
const pauseSchedules = async (lucid: Lucid, except?: string) => {
	const admin = await lucid.admin();
	const schedules = await admin.request<{ data: { key: string }[] }>({
		path: "/api/v1/jobs/schedules",
		query: { perPage: 100 },
	});
	expect(schedules.status).toBe(200);
	await lucid.query((db) =>
		db
			.insertInto("lucid_job_schedule_overrides")
			.values(
				schedules.body.data
					.filter(({ key }) => key !== except)
					.map(({ key }) => ({
						schedule_key: key,
						paused_at: new Date().toISOString(),
					})),
			)
			.execute(),
	);
};

//* a runtime that sleeps between ticks only logs a failing query here and ticks every minute
describe("the scheduler's next run time", () => {
	requires("plugin:harness-jobs");
	//* it pauses schedules straight in the database, so only this file's CMS has them paused
	requires("mode:host");

	test.afterEach(async ({ lucid }) => {
		await resetScheduler(lucid);
	});

	test("finds a due schedule and a delayed job, and every schedule hint answers", async ({
		lucid,
	}) => {
		const now = Date.now();
		const hinted = await readNextRun(lucid, new Date(now));
		expect(hinted.hints.length).toBeGreaterThan(0);
		for (const hint of hinted.hints) {
			expect(hint, hint.key).toMatchObject({ error: null });
		}

		//* the probes run at half past twelve on the first, so one ticked for a past month is due now
		await pauseSchedules(lucid, PROBE_SCHEDULES.runOnce);
		const due = await readNextRun(lucid, new Date("2020-01-01T12:00:00.000Z"));
		expect(due.nextRunAt).toBe("2020-01-01T12:30:00.000Z");

		await lucid.query((db) =>
			db
				.insertInto("lucid_job_schedule_overrides")
				.values({
					schedule_key: PROBE_SCHEDULES.runOnce,
					paused_at: new Date().toISOString(),
				})
				.execute(),
		);
		const runAt = new Date(Math.ceil(now / 1000) * 1000 + 60 * 60_000);
		await enqueueProbe(lucid, {
			tag: uniqueTag("next-run"),
			steps: ["succeed"],
			runAt,
		});
		//* a queue that delivers late has the job already, so the scheduler only checks it arrived
		const expected = lucid.capabilities.includes("queue.delayedDelivery")
			? runAt.getTime() + STALE_DISPATCH_MS
			: runAt.getTime();
		const waiting = await readNextRun(lucid, new Date(now));
		expect(waiting.nextRunAt).toBe(new Date(expected).toISOString());
	});
});
