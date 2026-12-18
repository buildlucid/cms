import { expect, test, vi } from "vitest";
import constants from "../../constants/constants.js";
import { LucidError } from "../../utils/errors/index.js";
import type { LucidHost } from "./create-lucid-host.js";
import handleDevTask from "./handle-dev-task.js";

const runSync = vi.hoisted(() => vi.fn(async () => {}));
const runPlugin = vi.hoisted(() => vi.fn(async () => "local"));
vi.mock("./tasks/index.js", () => ({
	default: {
		sync: { local: false, execute: runSync },
		plugin: { local: true, execute: runPlugin },
	},
}));

const dev = { token: "task-token" };
const resources = { migrations: [], seeds: [] };
// Enough of a host for a task that doesn't connect to the database.
const host = {
	resolveEnv: () => ({}),
	config: { db: {}, migrations: [] },
} as unknown as LucidHost;
const getHost = async () => host;

const taskRequest = (name: string, token?: string) =>
	new Request(`http://localhost${constants.tasks.path}${name}`, {
		method: "POST",
		headers: token ? { [constants.dev.taskTokenHeader]: token } : {},
		body: "{}",
	});

test("leaves task requests without the server's token to the app", async () => {
	await expect(
		handleDevTask({ request: taskRequest("sync"), getHost, dev, resources }),
	).resolves.toBeUndefined();
	await expect(
		handleDevTask({
			request: taskRequest("sync", "wrong"),
			getHost,
			dev,
			resources,
		}),
	).resolves.toBeUndefined();
});

test("answers 404 for a task Lucid doesn't have and 500 for one that fails", async () => {
	const missing = await handleDevTask({
		request: taskRequest("deploy", dev.token),
		getHost,
		dev,
		resources,
	});
	const failed = await handleDevTask({
		request: taskRequest("sync", dev.token),
		getHost: async () => {
			throw new LucidError({ message: 'The "SECRET" secret is missing.' });
		},
		dev,
		resources,
	});

	expect(missing?.status).toBe(404);
	await expect(missing?.json()).resolves.toEqual({
		message: 'Lucid has no "deploy" task.',
	});
	expect(failed?.status).toBe(500);
	await expect(failed?.json()).resolves.toEqual({
		message: 'The "SECRET" secret is missing.',
	});
});

test("forwards tasks without starting the local host, except plugin tasks, which run locally", async () => {
	const forward = vi.fn(async () => "deployed");
	const start = vi.fn(getHost);
	const run = async (name: string, options: { forward?: typeof forward }) => {
		const response = await handleDevTask({
			request: taskRequest(name, dev.token),
			getHost: start,
			dev,
			resources,
			...options,
		});
		return response?.json();
	};

	await expect(run("sync", { forward })).resolves.toEqual({
		result: "deployed",
	});
	expect(start).not.toHaveBeenCalled();

	await expect(run("plugin", { forward })).resolves.toEqual({
		result: "local",
	});
	await expect(run("sync", {})).resolves.toEqual({});
	expect(forward).toHaveBeenCalledExactlyOnceWith("sync", {});
	expect(start).toHaveBeenCalledTimes(2);
	expect(runPlugin).toHaveBeenCalledOnce();
	expect(runSync).toHaveBeenCalledOnce();
});
