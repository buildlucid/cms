import { afterAll, beforeAll, expect, test, vi } from "vitest";
import z from "zod";
import {
	createJobsContext,
	createTestQueueAdapter,
} from "../../utils/test-helpers/create-jobs-context.js";
import getTestConfig from "../../utils/test-helpers/get-test-config.js";
import defineJob from "../jobs/define-job.js";
import createToolkit from "./create-toolkit.js";
import defineToolkit from "./define-toolkit.js";

const fixture = getTestConfig();
beforeAll(() => fixture.migrate());
afterAll(() => fixture.destroy());

const job = defineJob({
	key: "test:transaction",
	version: 1,
	input: z.null(),
	handler: async () => {},
});

test("plugin writes and jobs commit together and uncommitted work rolls back", async () => {
	const publish = vi.fn(async () => undefined);
	const context = await createJobsContext(fixture, {
		jobs: [job],
		adapter: createTestQueueAdapter(publish),
	});
	const toolkit = createToolkit({
		...context,
		config: {
			...context.config,
			plugins: [
				{
					key: "test",
					configure: () => undefined,
					toolkit: defineToolkit({
						key: "records",
						create: ({ context }) => ({
							add: (key: string) =>
								context.db.kysely
									.insertInto("lucid_collections")
									.values({ key })
									.execute(),
						}),
					}),
				},
			],
		},
	});

	const input = { job, payload: null, actor: { type: "system" } } as const;
	{
		await using tx = await toolkit.startTransaction();
		await tx.records?.add("discarded");
		expect((await tx.jobs.enqueueSingle(input)).error).toBeUndefined();
	}
	expect(publish).not.toHaveBeenCalled();
	await using tx = await toolkit.startTransaction();
	await tx.records?.add("kept");
	await using child = await tx.startTransaction();
	await child.records?.add("child");
	expect((await child.jobs.enqueueSingle(input)).error).toBeUndefined();
	await child.commit();
	expect(publish).not.toHaveBeenCalled();
	await tx.commit();

	expect(publish).toHaveBeenCalledOnce();
	const rows = await context.db.kysely
		.selectFrom("lucid_collections")
		.select("key")
		.orderBy("key")
		.execute();
	expect(rows).toEqual([{ key: "child" }, { key: "kept" }]);
	const jobs = await context.db.kysely
		.selectFrom("lucid_jobs")
		.select("job_id")
		.execute();
	expect(jobs).toHaveLength(1);
});

test("a plugin factory failure releases the transaction", async () => {
	const context = await createJobsContext(fixture, {
		jobs: [],
		adapter: createTestQueueAdapter(),
	});
	const toolkit = createToolkit({
		...context,
		config: {
			...context.config,
			plugins: [
				{
					key: "broken",
					configure: () => undefined,
					toolkit: defineToolkit({
						key: "broken",
						create: ({ context }) => {
							if (context.db.isTransaction)
								throw new Error("Cannot bind plugin");
							return {};
						},
					}),
				},
			],
		},
	});
	await expect(toolkit.startTransaction()).rejects.toThrow(
		"Cannot bind plugin",
	);
	await using next = await createToolkit(context).startTransaction();
	await next.rollback();
});

declare module "./types.js" {
	interface ToolkitServices {
		records: { add(key: string): Promise<unknown> };
	}
}
