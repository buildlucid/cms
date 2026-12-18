import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import z from "zod";
import createServiceContext from "../../../utils/services/create-service-context.js";
import { transactional } from "../../../utils/services/transactions/index.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import getTestConfig from "../../../utils/test-helpers/get-test-config.js";
import QueryWritePlugin from "../../db/client/query/write-plugin.js";
import { copy, createTranslationStore } from "../../i18n/index.js";
import inlineQueueAdapter from "../../queue/adapters/inline.js";
import type { LucidHost } from "../../runtime/create-lucid-host.js";
import setupJobScheduler from "../../runtime/setup-job-scheduler.js";
import createTaskServiceContext from "../../runtime/tasks/create-task-service-context.js";
import type { AdapterRuntimeContext } from "../../runtime/types.js";
import defineJob from "../define-job.js";

const fixture = getTestConfig();
const wake = vi.fn();
const translationStore = createTranslationStore({
	defaultLocale: "en",
	bundles: {},
});
let context: ServiceContext;

const insert = (on: ServiceContext, key: string) =>
	on.db.kysely.insertInto("lucid_collections").values({ key }).execute();

const job = defineJob({
	key: "test:scheduled-write",
	version: 1,
	input: z.null(),
	schedules: [{ key: "every-minute", cron: "* * * * *", input: null }],
	handler: async ({ context }) => {
		await insert(context, "wake_scheduled_job");
	},
});

const createContext = async (scheduler?: AdapterRuntimeContext["scheduler"]) =>
	createServiceContext({
		config: { ...(await fixture.getConfig()), jobs: [job] },
		database: await fixture.getDatabase(),
		translationStore,
		queue: inlineQueueAdapter(),
		runtimeContext: {
			runtime: "test",
			host: "lucid",
			compiled: false,
			getConnectionInfo: () => ({ remote: {} }),
			buildModule: null,
			scheduler,
		},
	});

beforeAll(async () => {
	await fixture.migrate();
	context = await createContext({ wake });
});
beforeEach(() => {
	wake.mockReset();
});
afterAll(() => fixture.destroy());

test("wakes the scheduler after a write, and not after a read", async () => {
	await context.db.kysely.selectFrom("lucid_collections").selectAll().execute();
	await sql`select 1`.execute(context.db.kysely);
	expect(wake).not.toHaveBeenCalled();

	await insert(context, "wake_outside");
	expect(wake).toHaveBeenCalledOnce();
	expect(wake).toHaveBeenCalledWith(context);
});

test("wakes once a transaction commits, and never for one that rolls back", async () => {
	const failure = await transactional(async (transaction) => {
		await insert(transaction, "wake_rolled_back");
		return {
			error: {
				status: 400,
				message: copy("server:core.errors.default.message"),
			},
			data: undefined,
		};
	})(context);
	expect(failure.error).toBeDefined();
	expect(wake).not.toHaveBeenCalled();

	await transactional(async (transaction) => {
		await insert(transaction, "wake_committed");
		await insert(transaction, "wake_committed_again");
		expect(wake).not.toHaveBeenCalled();
		return { error: undefined, data: undefined };
	})(context);
	expect(wake).toHaveBeenCalledOnce();
});

test("leaves the scheduler's own writes and the jobs it runs in process unwoken", async () => {
	const ticked = await setupJobScheduler().run(context, {
		scheduledAt: new Date("2026-08-30T09:15:00.000Z"),
	});
	expect(ticked.error).toBeUndefined();

	const written = await context.db.kysely
		.selectFrom("lucid_collections")
		.select("key")
		.where("key", "=", "wake_scheduled_job")
		.executeTakeFirst();
	expect(written).toBeDefined();
	expect(wake).not.toHaveBeenCalled();
});

test("wakes the scheduler after a runtime task's writes, which keep the host's runtime context", async () => {
	//* enough of a host for a task's service context
	const host = {
		config: context.config,
		translationStore,
		runtimeContext: context.runtimeContext,
		adapters: {},
	} as unknown as LucidHost;
	const database = await fixture.getDatabase();
	const task = createTaskServiceContext(
		{
			host,
			env: undefined,
			resources: { migrations: [], seeds: [] },
			connect: async () => database,
		},
		database,
	);

	await insert(task, "wake_task");
	expect(wake).toHaveBeenCalledOnce();
});

test("keeps a wake that throws out of the write", async () => {
	wake.mockImplementation(() => {
		throw new Error("The scheduler is unreachable.");
	});
	await expect(insert(context, "wake_throws")).resolves.toBeDefined();

	wake.mockImplementation(async () => {
		throw new Error("The scheduler is unreachable.");
	});
	await expect(insert(context, "wake_rejects")).resolves.toBeDefined();
	expect(wake).toHaveBeenCalledTimes(2);
});

test("tracks no writes without a runtime scheduler", async () => {
	const plain = await createContext();
	const plugins = plain.db.kysely.getExecutor().plugins;
	expect(plugins.some((plugin) => plugin instanceof QueryWritePlugin)).toBe(
		false,
	);
});
