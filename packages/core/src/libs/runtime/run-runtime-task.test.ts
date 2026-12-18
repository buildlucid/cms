import { expect, test, vi } from "vitest";
import type { LucidHost } from "./create-lucid-host.js";
import runRuntimeTask from "./run-runtime-task.js";
import type { RuntimeTaskContext } from "./tasks/types.js";

const runTask = vi.hoisted(() =>
	vi.fn(async (context: RuntimeTaskContext) => {
		await context.connect();
		throw new Error("Task failed");
	}),
);
vi.mock("./tasks/index.js", () => ({
	default: {
		"migrate:status": { local: false, execute: runTask },
		sync: { local: false, execute: runTask },
	},
}));

const createHost = () => {
	const destroy = vi.fn(async () => {});
	const registerExternalMigrations = vi.fn();
	const host = {
		resolveEnv: () => ({}),
		config: {
			db: {
				connect: () => ({ destroy }),
				registerExternalMigrations,
			},
			migrations: [],
		},
	} as unknown as LucidHost;
	return { getHost: async () => host, destroy, registerExternalMigrations };
};

/** A project migration file, whose import the test watches. */
const createMigration = () => {
	const load = vi.fn(async () => ({}));
	return {
		load,
		resources: { migrations: [{ path: "1.ts", load }], seeds: [] },
	};
};

test("rejects task names Lucid doesn't have before running anything", async () => {
	const { getHost, registerExternalMigrations } = createHost();

	await expect(
		runRuntimeTask({
			getHost,
			resources: { migrations: [], seeds: [] },
			name: "deploy",
			input: {},
		}),
	).rejects.toMatchObject({
		message: 'Lucid has no "deploy" task.',
		error: { status: 404 },
	});
	expect(registerExternalMigrations).not.toHaveBeenCalled();
});

test("imports project migrations only for migration tasks", async () => {
	const { getHost, registerExternalMigrations } = createHost();
	const sync = createMigration();
	const status = createMigration();

	await runRuntimeTask({
		getHost,
		resources: sync.resources,
		name: "sync",
		input: {},
	}).catch(() => undefined);
	await runRuntimeTask({
		getHost,
		resources: status.resources,
		name: "migrate:status",
		input: {},
	}).catch(() => undefined);

	expect(sync.load).not.toHaveBeenCalled();
	expect(status.load).toHaveBeenCalledOnce();
	expect(registerExternalMigrations).toHaveBeenCalledOnce();
});

test("destroys the task's connection when the task fails", async () => {
	const { getHost, destroy } = createHost();

	await expect(
		runRuntimeTask({
			getHost,
			resources: { migrations: [], seeds: [] },
			name: "sync",
			input: {},
		}),
	).rejects.toThrow("Task failed");
	expect(destroy).toHaveBeenCalledOnce();
});
