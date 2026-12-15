import { expect, test, vi } from "vitest";
import constants from "./constants.js";
import { createHostedWorker, createWorker } from "./entry.js";

vi.mock("cloudflare:workers", () => ({ DurableObject: class {} }));

test("concurrent HTTP and scheduled events share startup and can retry it after failure", async () => {
	const failure = new Error("Failed to start");
	const runtime = vi.fn(async () => {
		throw failure;
	});
	const { worker } = createWorker({
		host: {
			definition: {
				runtime,
				db: { adapter: "test", resolve: vi.fn() },
				config: vi.fn(),
			},
			meta: {},
			translationBundles: {},
		},
		pluginModules: {},
	});
	const pending: Promise<unknown>[] = [];
	const ctx = { waitUntil: (task: Promise<unknown>) => pending.push(task) };
	const env = {};
	const request = new Request("https://example.com/api/health");
	const tick = { cron: constants.JOB_SCHEDULER_CRON, scheduledTime: 0 };
	const fetch = worker.fetch(request, env, ctx);
	worker.scheduled(tick, env, ctx);
	const results = await Promise.allSettled([fetch, ...pending]);
	// The request, the scheduler and the initiating event's waitUntil all see the failure.
	expect(results).toHaveLength(3);
	for (const result of results) {
		expect(result).toEqual({ status: "rejected", reason: failure });
	}
	expect(runtime).toHaveBeenCalledOnce();

	await expect(worker.fetch(request, env, ctx)).rejects.toThrow(failure);
	expect(runtime).toHaveBeenCalledTimes(2);
});

test.each([
	{ schedule: "lucid", hostTicks: 0, lucidTicks: 1 },
	{ schedule: "shared", hostTicks: 1, lucidTicks: 1 },
	{ schedule: "host", hostTicks: 1, lucidTicks: 0 },
] as const)(
	"routes the minute tick to $schedule and other events only to the host",
	async ({ schedule, hostTicks, lucidTicks }) => {
		const destroy = vi.fn();
		const createInvocation = vi.fn(async () => ({
			destroy,
			getToolkit: vi.fn(),
			handle: vi.fn(),
			getServiceContext: vi
				.fn()
				.mockResolvedValue({ config: { role: "content" } }),
		}));
		const hostWorker = {
			fetch: () => new Response(),
			scheduled: vi.fn(),
		};
		const worker = createHostedWorker(
			{
				createInvocation,
				handle: vi.fn(),
				destroy: vi.fn(),
				withPlatform: (_, run) => run(),
			},
			hostWorker,
			{},
			schedule,
		);
		const waitUntil = vi.fn();
		const env = {};
		const ctx = { waitUntil };
		const midnight = { cron: "0 0 * * *", scheduledTime: 0 };
		await worker.scheduled(midnight, env, ctx);
		expect(hostWorker.scheduled).toHaveBeenCalledWith(midnight, env, ctx);
		expect(hostWorker.scheduled.mock.contexts[0]).toBe(hostWorker);
		expect(createInvocation).not.toHaveBeenCalled();

		await worker.scheduled(
			{ cron: constants.JOB_SCHEDULER_CRON, scheduledTime: 0 },
			env,
			ctx,
		);
		await Promise.all(waitUntil.mock.calls.map(([promise]) => promise));
		expect(hostWorker.scheduled).toHaveBeenCalledTimes(1 + hostTicks);
		expect(waitUntil).toHaveBeenCalledTimes(lucidTicks);
		expect(destroy).toHaveBeenCalledTimes(lucidTicks);
	},
);

test("keeps the host Worker's own queues on its own queue handler", async () => {
	const handled: unknown[] = [];
	const lucidQueue = vi.fn(async () => undefined);
	const hostWorker = {
		fetch: () => new Response(),
		queue(batch: unknown) {
			this.handle(batch);
		},
		handle(batch: unknown) {
			handled.push(batch);
		},
	};
	const worker = createHostedWorker(
		{
			createInvocation: async () => ({ destroy: async () => undefined }),
		} as never,
		hostWorker,
		{ queue: lucidQueue },
	);
	const env = {
		[constants.QUEUE_ROUTES_BINDING]: { "my-site-lucid-queue": "jobs" },
	};
	const ctx = { waitUntil: vi.fn() };
	const lucidBatch = { queue: "my-site-lucid-queue", retryAll: vi.fn() };
	const hostBatch = { queue: "imports", retryAll: vi.fn() };

	await worker.queue?.(lucidBatch, env, ctx);
	await worker.queue?.(hostBatch, env, ctx);

	expect(lucidQueue).toHaveBeenCalledOnce();
	expect(lucidQueue).toHaveBeenCalledWith(
		expect.objectContaining({ event: lucidBatch }),
	);
	expect(handled).toEqual([hostBatch]);
});
