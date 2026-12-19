import type { ServiceContext } from "@lucidcms/core/types";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const workers = vi.hoisted(() => ({
	waitUntil: vi.fn<(promise: Promise<unknown>) => void>(),
}));
vi.mock("cloudflare:workers", () => workers);

const { default: workersScheduler } = await import("./workers-scheduler.js");

const NOON = Date.parse("2026-12-17T12:00:00.000Z");

beforeEach(() => {
	vi.useFakeTimers({ now: NOON });
});
afterEach(() => {
	vi.useRealTimers();
	vi.clearAllMocks();
});

test("calls the scheduler object only while no tick is known to start more than a few seconds ahead", async () => {
	const wake = vi.fn(async () => NOON + 60_000);
	const context = {
		env: {
			LUCID_SCHEDULER: {
				idFromName: (name: string) => name,
				get: () => ({ wake }),
			},
		},
	} as unknown as ServiceContext;

	await workersScheduler.wake(context);
	expect(wake).toHaveBeenCalledOnce();
	expect(workers.waitUntil).toHaveBeenCalledOnce();

	vi.setSystemTime(NOON + 50_000);
	await workersScheduler.wake(context);
	expect(wake).toHaveBeenCalledOnce();

	vi.setSystemTime(NOON + 56_000);
	await workersScheduler.wake(context);
	expect(wake).toHaveBeenCalledTimes(2);
});

test("wakes the deployed scheduler through its Worker's scheduler service under --remote", async () => {
	const now = NOON + 60 * 60_000;
	vi.setSystemTime(now);
	const wake = vi.fn(async () => now + 60_000);
	const context = {
		env: { LUCID_SCHEDULER: { wake } },
	} as unknown as ServiceContext;

	await workersScheduler.wake(context);
	expect(wake).toHaveBeenCalledOnce();
});

test("settles once the wakes in flight have finished, as a command's task server stops when its task responds", async () => {
	const now = NOON + 2 * 60 * 60_000;
	vi.setSystemTime(now);
	const wake = () =>
		new Promise<number>((resolve) => {
			setTimeout(() => resolve(now + 60_000), 1_000);
		});
	const context = {
		env: { LUCID_SCHEDULER: { wake } },
	} as unknown as ServiceContext;

	const woken = workersScheduler.wake(context);
	let settled = false;
	const settling = workersScheduler.settle().then(() => {
		settled = true;
	});

	await vi.advanceTimersByTimeAsync(999);
	expect(settled).toBe(false);

	await vi.advanceTimersByTimeAsync(1);
	await Promise.all([woken, settling]);
	expect(settled).toBe(true);
});
