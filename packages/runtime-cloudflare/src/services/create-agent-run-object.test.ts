import { executeHostedAgentRun } from "@lucidcms/core/runtime";
import type {
	EnvironmentVariables,
	LucidInvocation,
} from "@lucidcms/core/types";
import { afterEach, expect, test, vi } from "vitest";
import createAgentRunObject from "./create-agent-run-object.js";

vi.mock("cloudflare:workers", () => ({
	DurableObject: class {
		constructor(
			protected ctx: unknown,
			protected env: unknown,
		) {}
	},
}));
vi.mock("@lucidcms/core/runtime", () => ({
	executeHostedAgentRun: vi.fn(),
	logger: { error: vi.fn() },
	startAgentRunStream: vi.fn(() => ({ initialCursor: "live:epoch:0" })),
	watchAgentRun: vi.fn(),
}));

const answer = {
	interactionId: "interaction",
	response: {},
	action: "submit" as const,
	userId: 1,
};

const createObject = (env: EnvironmentVariables = {}) => {
	const storage = {
		entries: new Map<string, unknown>(),
		alarm: null as number | null,
	};
	const ctx = {
		storage: {
			get: async (key: string) => storage.entries.get(key),
			put: async (key: string, value: unknown) => {
				storage.entries.set(key, value);
			},
			deleteAll: async () => {
				storage.entries.clear();
				storage.alarm = null;
			},
			getAlarm: async () => storage.alarm,
			setAlarm: async (time: number) => {
				storage.alarm = time;
			},
		},
		waitUntil: vi.fn(),
	};
	const invocation = {
		getServiceContext: async () => ({ config: {} }),
		destroy: vi.fn(),
	} as unknown as LucidInvocation;
	const createInvocation = vi.fn(async () => invocation);
	const LucidAgentRun = createAgentRunObject(createInvocation);
	const object = new LucidAgentRun(ctx as never, env as never) as InstanceType<
		typeof LucidAgentRun
	> & { alarm(): Promise<void> };
	const fire = () => {
		storage.alarm = null;
		return object.alarm();
	};

	return { object, storage, invocation, createInvocation, fire };
};

afterEach(() => {
	vi.clearAllMocks();
	vi.useRealTimers();
});

test("keeps the pending answer through a pause and a failed platform check, then runs it once", async () => {
	vi.useFakeTimers({ now: 0 });
	const isActive = vi
		.fn()
		.mockResolvedValueOnce(false)
		.mockRejectedValueOnce(new Error("Offline"))
		.mockResolvedValueOnce(true);
	const { object, storage, createInvocation, fire } = createObject({
		LUCID_PLATFORM: { isActive },
	});
	await object.start({ runId: "run", answer });
	createInvocation.mockClear();

	for (const now of [0, 60_000]) {
		vi.setSystemTime(now);
		await fire();
		expect(storage.alarm).toBe(now + 60_000);
		expect(createInvocation).not.toHaveBeenCalled();
		expect(storage.entries.get("pending")).toMatchObject({
			runId: "run",
			answer,
		});
	}

	vi.setSystemTime(120_000);
	await fire();
	expect(executeHostedAgentRun).toHaveBeenCalledExactlyOnceWith(
		expect.anything(),
		{
			runId: "run",
			answer,
		},
	);
	expect(storage.entries.size).toBe(0);
	expect(storage.alarm).toBeNull();
});

test.each([true, false])(
	"a delayed platform check leaves a newer start's immediate alarm in place (active: %s)",
	async (active) => {
		vi.useFakeTimers({ now: 0 });
		const next = { ...answer, interactionId: "next" };
		const { object, storage, fire } = createObject({
			LUCID_PLATFORM: {
				isActive: async () => {
					await object.start({ runId: "run", answer: next });
					return active;
				},
			},
		});
		await object.start({ runId: "run", answer });
		await fire();

		expect(executeHostedAgentRun).not.toHaveBeenCalled();
		expect(storage.alarm).toBe(0);
		expect(storage.entries.get("pending")).toMatchObject({ answer: next });
	},
);

test.each([{ rejects: true }, { rejects: false }])(
	"an alarm keeps a slice that rejects, and its answer, for Cloudflare to retry, and leaves nothing stored after the last slice (rejects: $rejects)",
	async ({ rejects }) => {
		const { object, storage, invocation, fire } = createObject();
		if (rejects) {
			vi.mocked(executeHostedAgentRun).mockRejectedValueOnce(
				new Error("Retry"),
			);
		} else {
			vi.mocked(executeHostedAgentRun).mockResolvedValueOnce(undefined);
		}

		await object.start({ runId: "run", answer });
		const alarm = fire();

		if (rejects) {
			await expect(alarm).rejects.toThrow("Retry");
			expect(storage.entries.get("pending")).toMatchObject({
				runId: "run",
				answer,
			});
		} else {
			await alarm;
			expect(storage.entries.size).toBe(0);
			expect(storage.alarm).toBeNull();
		}
		expect(invocation.destroy).toHaveBeenCalled();
	},
);

test("a start saved while a slice runs keeps its slice and alarm after that slice ends", async () => {
	const { object, storage, fire } = createObject();
	const next = { ...answer, interactionId: "next" };
	vi.mocked(executeHostedAgentRun).mockImplementationOnce(async () => {
		await object.start({ runId: "run", answer: next });
	});

	await object.start({ runId: "run", answer });
	await fire();

	expect(storage.entries.get("pending")).toMatchObject({ answer: next });
	expect(storage.alarm).not.toBeNull();
});
