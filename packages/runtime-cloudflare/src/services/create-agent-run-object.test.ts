import { executeHostedAgentRun } from "@lucidcms/core/runtime";
import type { LucidInvocation } from "@lucidcms/core/types";
import { expect, test, vi } from "vitest";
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
	startAgentRunStream: vi.fn(() => ({ initialCursor: "live:epoch:0" })),
	watchAgentRun: vi.fn(),
}));

const answer = {
	interactionId: "interaction",
	response: {},
	action: "submit" as const,
	userId: 1,
};

/** Creates a run object over in-memory storage, where `deleteAll()` also clears the alarm as it does on Cloudflare. */
const createObject = () => {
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
	const LucidAgentRun = createAgentRunObject(async () => invocation);
	const object = new LucidAgentRun(ctx as never, {} as never) as InstanceType<
		typeof LucidAgentRun
	> & { alarm(): Promise<void> };

	return { object, storage, invocation };
};

test.each([{ rejects: true }, { rejects: false }])(
	"an alarm keeps a slice that rejects, and its answer, for Cloudflare to retry, and leaves nothing stored after the last slice (rejects: $rejects)",
	async ({ rejects }) => {
		const { object, storage, invocation } = createObject();
		if (rejects) {
			vi.mocked(executeHostedAgentRun).mockRejectedValueOnce(
				new Error("Retry"),
			);
		} else {
			vi.mocked(executeHostedAgentRun).mockResolvedValueOnce(undefined);
		}

		await object.start({ runId: "run", answer });
		const alarm = object.alarm();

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
	const { object, storage } = createObject();
	const next = { ...answer, interactionId: "next" };
	vi.mocked(executeHostedAgentRun).mockImplementationOnce(async () => {
		// The running alarm has fired, so an alarm left afterwards is the newer start's.
		storage.alarm = null;
		await object.start({ runId: "run", answer: next });
	});

	await object.start({ runId: "run", answer });
	await object.alarm();

	expect(storage.entries.get("pending")).toMatchObject({ answer: next });
	expect(storage.alarm).not.toBeNull();
});
