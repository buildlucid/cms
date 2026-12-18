import { expect, test, vi } from "vitest";
import packageJson from "../../../package.json" with { type: "json" };
import constants from "../../constants/constants.js";
import { LucidError } from "../../utils/errors/index.js";
import cliLogger from "../cli/logger.js";
import { type CliOutputStream, captureCliOutput } from "../cli/output.js";
import type { LucidHost } from "./create-lucid-host.js";
import handleRemoteTask from "./handle-remote-task.js";
import runRemoteTask from "./run-remote-task.js";

const runSync = vi.hoisted(() => vi.fn());
vi.mock("./tasks/index.js", () => ({
	default: { sync: { local: false, execute: runSync } },
}));

// Enough of a host for a task that doesn't connect to the database.
const host = {
	resolveEnv: () => ({}),
	config: { db: {}, migrations: [] },
} as unknown as LucidHost;
const resources = { migrations: [], seeds: [] };

const getHost = async () => host;

/** A deployment's task entry, answering through the production handler. */
const createDeployment = (start = getHost) => ({
	fetch: (request: Request) =>
		handleRemoteTask({ request, getHost: start, resources }),
});

/** Runs a task in the deployment from a command, collecting what it prints. */
const runFromCommand = async (
	name: string,
	deployment = createDeployment(),
) => {
	const lines: Array<[CliOutputStream, string]> = [];
	const result = await captureCliOutput(
		(stream, message) => lines.push([stream, message]),
		() => runRemoteTask(deployment, name, {}),
	).catch((error: unknown) => ({ error }));
	return { lines, result };
};

test("the command prints the task's output on its stream and gets its result", async () => {
	runSync.mockImplementationOnce(async (_context, input) => {
		cliLogger.log("Syncing");
		cliLogger.error("Locale missing");
		return { synced: true, input };
	});

	const { lines, result } = await runFromCommand("sync");

	expect(lines).toEqual([
		["stdout", "Syncing"],
		["stderr", expect.stringContaining("Locale missing")],
	]);
	expect(result).toEqual({ synced: true, input: {} });
});

test("a task that returns nothing gives the command undefined, as a local run does", async () => {
	runSync.mockImplementationOnce(async () => undefined);

	const { result } = await runFromCommand("sync");

	expect(result).toBeUndefined();
});

test("a failed task's error reaches the command, with the stack only for unexpected errors", async () => {
	runSync.mockImplementationOnce(async () => {
		cliLogger.info("Starting");
		throw new LucidError({ message: "Sync failed" });
	});
	runSync.mockImplementationOnce(async () => {
		throw new TypeError("Broken");
	});

	const expected = await runFromCommand("sync");
	const unexpected = await runFromCommand("sync");

	expect(expected.lines).toEqual([
		["stdout", expect.stringContaining("Starting")],
	]);
	expect(expected.result).toEqual({ error: expect.any(LucidError) });
	expect(expected.result).toMatchObject({ error: { message: "Sync failed" } });
	expect(unexpected.result).toMatchObject({
		error: {
			message: "Broken",
			stack: expect.stringContaining("TypeError: Broken"),
		},
	});
});

test("a deployment on another Lucid version runs nothing and the command says which to deploy", async () => {
	const request = new Request(`https://lucid${constants.tasks.path}sync`, {
		method: "POST",
		headers: { [constants.headers.version]: "0.0.1" },
		body: "{}",
	});
	runSync.mockClear();
	const start = vi.fn(getHost);
	const refused = await handleRemoteTask({
		request,
		getHost: start,
		resources,
	});
	expect(refused.status).toBe(409);
	expect(refused.headers.get(constants.headers.version)).toBe(
		packageJson.version,
	);
	expect(runSync).not.toHaveBeenCalled();
	expect(start).not.toHaveBeenCalled();

	const older = {
		fetch: async () =>
			new Response(null, {
				status: 409,
				headers: { [constants.headers.version]: "0.0.1" },
			}),
	};
	await expect(runRemoteTask(older, "sync", {})).rejects.toThrow(
		`The deployed site runs Lucid 0.0.1, but this project has ${packageJson.version}. Deploy the project, then run the command again.`,
	);
});

test("a deployment that can't start sends the command the reason as the task's error", async () => {
	const failing = createDeployment(async () => {
		throw new LucidError({ message: 'The "SECRET" secret is missing.' });
	});

	const { result } = await runFromCommand("sync", failing);

	expect(result).toMatchObject({
		error: { message: 'The "SECRET" secret is missing.' },
	});
});

test("only a POST to a task path reaches a task", async () => {
	const answer = (method: string, path: string) =>
		handleRemoteTask({
			request: new Request(`https://lucid${path}`, {
				method,
				headers: { [constants.headers.version]: packageJson.version },
			}),
			getHost,
			resources,
		});

	for (const response of [
		await answer("GET", `${constants.tasks.path}sync`),
		await answer("POST", "/api/sync"),
	]) {
		expect(response.status).toBe(404);
		expect(response.headers.get(constants.headers.version)).toBe(
			packageJson.version,
		);
	}
});
