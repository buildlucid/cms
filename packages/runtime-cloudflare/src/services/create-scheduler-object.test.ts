import { setupJobScheduler } from "@lucidcms/core/runtime";
import type {
	EnvironmentVariables,
	LucidInvocation,
} from "@lucidcms/core/types";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import createSchedulerObject from "./create-scheduler-object.js";

vi.mock("cloudflare:workers", () => ({
	DurableObject: class {
		constructor(
			protected ctx: unknown,
			protected env: unknown,
		) {}
	},
}));
vi.mock("@lucidcms/core/runtime", () => ({
	logger: { debug: vi.fn(), error: vi.fn() },
	setupJobScheduler: vi.fn(),
}));

const MINUTE = 60_000;
const NOON = Date.parse("2026-12-17T12:00:00.000Z");

type Result<T> =
	| { error: undefined; data: T }
	| { error: { message: string }; data: undefined };

const scheduler = {
	run: vi.fn<
		(
			context: unknown,
			options: { scheduledAt: Date },
		) => Promise<Result<undefined>>
	>(),
	getNextRunAt:
		vi.fn<
			(
				context: unknown,
				options: { scheduledAt: Date },
			) => Promise<Result<string | null>>
		>(),
};

type Storage = { entries: Map<string, unknown>; alarm: number | null };

const createObject = (
	build: Partial<Parameters<typeof createSchedulerObject>[1]> = {},
	storage: Storage = { entries: new Map(), alarm: null },
	env: EnvironmentVariables = {},
) => {
	const ctx = {
		storage: {
			get: async (key: string) => storage.entries.get(key),
			put: async (key: string, value: unknown) => {
				storage.entries.set(key, value);
			},
			getAlarm: async () => storage.alarm,
			setAlarm: async (time: number) => {
				storage.alarm = time;
			},
		},
		waitUntil: vi.fn(),
	};
	const invocation = {
		getServiceContext: async () => ({
			translate: { english: (message: string) => message },
		}),
		destroy: vi.fn(),
	} as unknown as LucidInvocation;
	const createInvocation = vi.fn(async () => invocation);
	const LucidScheduler = createSchedulerObject(createInvocation, {
		id: "build-1",
		...build,
	});
	const object = new LucidScheduler(ctx as never, env as never) as InstanceType<
		typeof LucidScheduler
	> & { alarm(): Promise<void> };
	const fire = () => {
		storage.alarm = null;
		return object.alarm();
	};

	return { object, storage, invocation, createInvocation, fire };
};

beforeEach(() => {
	vi.useFakeTimers({ now: NOON });
	vi.mocked(setupJobScheduler).mockReturnValue(
		scheduler as unknown as ReturnType<typeof setupJobScheduler>,
	);
	scheduler.run.mockResolvedValue({ error: undefined, data: undefined });
	scheduler.getNextRunAt.mockResolvedValue({ error: undefined, data: null });
});
afterEach(() => {
	vi.useRealTimers();
	vi.clearAllMocks();
});

test.each([
	{ when: "on time", firesAt: NOON + 200, tickAt: NOON },
	{ when: "late", firesAt: NOON + 40_000, tickAt: NOON },
	{ when: "over a minute late", firesAt: NOON + 90_000, tickAt: NOON + 90_000 },
])(
	"ticks as of its alarm's time when it fires $when, after setting a fallback alarm",
	async ({ firesAt, tickAt }) => {
		const { object, storage, fire } = createObject();
		vi.setSystemTime(NOON - 30_000);
		await object.ensure();
		vi.setSystemTime(firesAt);
		scheduler.run.mockImplementationOnce(async () => {
			expect(storage.alarm).toBe(firesAt + MINUTE);
			return { error: undefined, data: undefined };
		});

		await fire();

		expect(scheduler.run).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
			scheduledAt: new Date(tickAt),
		});
		expect(scheduler.getNextRunAt).toHaveBeenCalledWith(expect.anything(), {
			scheduledAt: new Date(tickAt),
		});
	},
);

test.each([
	{
		when: "the tick fails",
		setup: () =>
			scheduler.run.mockResolvedValueOnce({
				error: { message: "Failed" },
				data: undefined,
			}),
		alarm: NOON + MINUTE,
	},
	{
		when: "the next run time can't be read",
		setup: () =>
			scheduler.getNextRunAt.mockResolvedValueOnce({
				error: { message: "Failed" },
				data: undefined,
			}),
		alarm: NOON + MINUTE,
	},
	{
		when: "the tick throws",
		setup: () => scheduler.run.mockRejectedValueOnce(new Error("Failed")),
		alarm: NOON + MINUTE,
	},
	{
		when: "no work is known",
		setup: () => {},
		alarm: NOON + 24 * 60 * MINUTE,
	},
	{
		when: "work is already due",
		setup: () =>
			scheduler.getNextRunAt.mockResolvedValueOnce({
				error: undefined,
				data: new Date(NOON - 1).toISOString(),
			}),
		alarm: NOON + MINUTE,
	},
	{
		when: "work is due later",
		setup: () =>
			scheduler.getNextRunAt.mockResolvedValueOnce({
				error: undefined,
				data: new Date(NOON + 17_500).toISOString(),
			}),
		alarm: NOON + 17_500,
	},
])("sets the next alarm when $when", async ({ setup, alarm }) => {
	const { storage, invocation, fire } = createObject();
	setup();

	await fire();

	expect(storage.alarm).toBe(alarm);
	expect(storage.entries.get("alarm")).toBe(alarm);
	expect(invocation.destroy).toHaveBeenCalledOnce();
});

test("a wake during a tick keeps the next alarm no later than the minute after it", async () => {
	const { object, storage, fire } = createObject();
	let woken: number | undefined;
	scheduler.run.mockImplementationOnce(async () => {
		vi.setSystemTime(NOON + 5_000);
		woken = await object.wake();
		return { error: undefined, data: undefined };
	});

	await fire();

	expect(storage.alarm).toBe(NOON + MINUTE);
	expect(woken).toBe(NOON + 5_000);
});

test.each([
	{ when: "paused", platform: { isActive: async () => false } },
	{
		when: "unavailable",
		platform: { isActive: vi.fn().mockRejectedValue(new Error("Offline")) },
	},
	{ when: "misconfigured", platform: null },
	{
		when: "returning a non-boolean",
		platform: { isActive: async () => "false" },
	},
])(
	"defers the tick when the platform is $when and checks again next minute",
	async ({ platform }) => {
		const env: EnvironmentVariables = { LUCID_PLATFORM: platform };
		const { createInvocation, storage, fire } = createObject(
			{},
			undefined,
			env,
		);

		await fire();
		expect(createInvocation).not.toHaveBeenCalled();
		expect(storage.alarm).toBe(NOON + MINUTE);

		env.LUCID_PLATFORM = { isActive: async () => true };
		vi.setSystemTime(NOON + MINUTE);
		await fire();
		expect(scheduler.run).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
			scheduledAt: new Date(NOON + MINUTE),
		});
		expect(storage.alarm).toBe(NOON + MINUTE + 24 * 60 * MINUTE);
	},
);

test.each([
	{ when: "no alarm is set", alarm: null, expected: NOON + MINUTE },
	{
		when: "the alarm is later",
		alarm: NOON + 5 * MINUTE,
		expected: NOON + MINUTE,
	},
	{
		when: "the alarm is earlier",
		alarm: NOON + 10_000,
		expected: NOON + 10_000,
	},
])(
	"a wake has a tick start by the next minute when $when",
	async ({ alarm, expected }) => {
		const { object, storage } = createObject();
		storage.alarm = alarm;

		await expect(object.wake()).resolves.toBe(expected);
		expect(storage.alarm).toBe(expected);
	},
);

test("leaves an alarm that fires in a command's task server to the server that handles requests", async () => {
	const { createInvocation, storage, fire } = createObject({
		dev: { token: "task-token", taskServer: true, handleTask: vi.fn() },
	});
	storage.alarm = NOON - MINUTE;

	await fire();

	expect(createInvocation).not.toHaveBeenCalled();
	expect(scheduler.run).not.toHaveBeenCalled();
	expect(storage.alarm).toBeNull();
});

test("ensure has a tick start by the next minute when no alarm is set, and the same build with an alarm does nothing", async () => {
	const { object, storage } = createObject();

	vi.setSystemTime(NOON + 5_000);
	await object.ensure();
	expect(storage.alarm).toBe(NOON + MINUTE);
	expect(storage.entries.get("alarm")).toBe(NOON + MINUTE);

	storage.alarm = NOON + 10 * MINUTE;
	await object.ensure();
	expect(storage.alarm).toBe(NOON + 10 * MINUTE);
});

test.each([
	{ when: "later", alarm: NOON + 60 * MINUTE, expected: NOON + MINUTE },
	{ when: "earlier", alarm: NOON + 10_000, expected: NOON + 10_000 },
])(
	"ensure has a new build plan again by the next minute, keeping an alarm that is $when",
	async ({ alarm, expected }) => {
		const { object, storage } = createObject();
		await object.ensure();
		storage.alarm = alarm;

		vi.setSystemTime(NOON + 5_000);
		const deployed = createObject({ id: "build-2" }, storage);
		await deployed.object.ensure();
		expect(storage.alarm).toBe(expected);

		storage.alarm = NOON + 60 * MINUTE;
		await deployed.object.ensure();
		expect(storage.alarm).toBe(NOON + 60 * MINUTE);
	},
);
