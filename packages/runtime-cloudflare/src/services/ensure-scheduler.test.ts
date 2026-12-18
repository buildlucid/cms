import { expect, test, vi } from "vitest";
import ensureScheduler from "./ensure-scheduler.js";

vi.mock("@lucidcms/core/runtime", () => ({ logger: { error: vi.fn() } }));

test("starts the scheduler once per isolate, and only on Workers that bind its namespace", async () => {
	const ensure = vi.fn(async () => {});
	const env = {
		LUCID_SCHEDULER: {
			idFromName: (name: string) => name,
			get: () => ({ ensure }),
		},
	};
	const ctx = { waitUntil: vi.fn() };

	ensureScheduler({}, ctx);
	//* under `--remote`, the deployed Worker's scheduler service, which the deployed Worker plans for
	ensureScheduler({ LUCID_SCHEDULER: { wake: vi.fn(), ensure } }, ctx);
	expect(ctx.waitUntil).not.toHaveBeenCalled();
	expect(ensure).not.toHaveBeenCalled();

	ensureScheduler(env, ctx);
	ensureScheduler(env, ctx);
	await Promise.all(ctx.waitUntil.mock.calls.map(([promise]) => promise));
	expect(ensure).toHaveBeenCalledOnce();
});
