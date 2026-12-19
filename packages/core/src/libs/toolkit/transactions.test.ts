import { afterAll, assert, beforeAll, expect, test, vi } from "vitest";
import z from "zod";
import { LucidError } from "../../utils/errors/index.js";
import {
	createJobsContext,
	createTestQueueAdapter,
} from "../../utils/test-helpers/create-jobs-context.js";
import createMemoryStorage from "../../utils/test-helpers/create-memory-storage.js";
import getTestConfig from "../../utils/test-helpers/get-test-config.js";
import defineHook from "../hooks/define-hook.js";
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

test("rejected uploads and replacements leave the original file intact when other work commits", async () => {
	const context = await createJobsContext(fixture, {
		jobs: [],
		adapter: createTestQueueAdapter(),
	});
	const storage = createMemoryStorage();
	const actor = { type: "system" } as const;
	const file = {
		fileName: "original.txt",
		mimeType: "text/plain",
		body: new TextEncoder().encode("original"),
	};
	const original = await createToolkit({
		...context,
		mediaStorage: [storage],
	}).media.uploadFile({ actor, file });
	assert(original.data, JSON.stringify(original.error));
	const row = await context.db.kysely
		.selectFrom("lucid_media")
		.select("key")
		.executeTakeFirstOrThrow();

	const reject = () => {
		throw new LucidError({ status: 409, message: "Rejected by hook" });
	};
	const toolkit = createToolkit({
		...context,
		mediaStorage: [storage],
		config: {
			...context.config,
			hooks: [
				defineHook({ service: "media", event: "afterCreate", handler: reject }),
				defineHook({ service: "media", event: "afterUpdate", handler: reject }),
			],
		},
	});
	await using tx = await toolkit.startTransaction();
	const upload = await tx.media.uploadFile({ actor, file });
	expect(upload.error?.status).toBe(409);
	const replacement = await tx.media.replaceFile({
		actor,
		file,
		id: original.data.id,
	});
	expect(replacement.error?.status).toBe(409);
	await tx.commit();

	expect(
		await context.db.kysely.selectFrom("lucid_media").select("key").execute(),
	).toEqual([row]);
	expect((await storage.getMeta(context, row)).error).toBeUndefined();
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
							if (context.db.isTransaction) {
								throw new Error("Cannot bind plugin");
							}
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
