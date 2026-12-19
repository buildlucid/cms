import { expect, test, vi } from "vitest";
import resolveLucidWorker from "./resolve-lucid-worker.js";

const confirm = vi.fn();
vi.mock("@lucidcms/core/vite", () => ({
	getRemoteTaskServer: (path: string) =>
		path === "remote" ? { confirm } : undefined,
	loadLucidProject: async (configPath: string) => ({
		project: {
			configPath,
			config: { role: "primary" },
			adapter: {
				key: "cloudflare",
				getOptions: () => ({ bindings: { r2: true } }),
			},
			artifacts: [],
			envVariables: [],
		},
	}),
}));

const worker = { name: "site", compatibilityDate: "2026-12-08" };

test("withLucid binds deployed tasks, resources and scheduler for the remote command alone", async () => {
	const [remote, local] = await Promise.all([
		resolveLucidWorker(worker, { configPath: "remote" }),
		resolveLucidWorker(worker),
	]);

	expect(confirm).toHaveBeenCalledTimes(1);
	expect(remote.env).toMatchObject({
		LUCID_TASKS: {
			type: "worker",
			worker: "site",
			exportName: "LucidTaskService",
			dev: { remote: true },
		},
		LUCID_SCHEDULER: {
			type: "worker",
			exportName: "LucidSchedulerService",
			dev: { remote: true },
		},
		LUCID_MEDIA_BUCKET: { type: "r2", dev: { remote: true } },
	});
	expect(remote.exports).not.toHaveProperty("LucidScheduler");
	expect(local.env).not.toHaveProperty("LUCID_TASKS");
	expect(local.env?.LUCID_MEDIA_BUCKET).not.toHaveProperty("dev");
	expect(local.exports).toHaveProperty("LucidScheduler");
});

test("an existing binding cannot redirect the remote command", async () => {
	await expect(
		resolveLucidWorker(
			{
				...worker,
				env: { LUCID_TASKS: { type: "worker", worker: "other" } },
			},
			{ configPath: "remote" },
		),
	).rejects.toThrow('Remove "LUCID_TASKS"');
});
