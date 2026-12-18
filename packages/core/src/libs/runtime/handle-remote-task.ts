import packageJson from "../../../package.json" with { type: "json" };
import constants from "../../constants/constants.js";
import { captureCliOutput } from "../cli/output.js";
import type { LucidHost } from "./create-lucid-host.js";
import runRuntimeTask from "./run-runtime-task.js";
import { describeTaskError } from "./task-error.js";
import type { TaskStreamLine } from "./task-stream.js";
import type { EnvironmentVariables, LucidBuildResources } from "./types.js";

/**
 * Runs a runtime task in the deployment that handles requests, with its own code, config and
 * secrets, for a runtime's private task entry that only Lucid's commands reach. Streams the lines
 * the task prints through `cliLogger` as they happen, then its result or error, as
 * newline-delimited JSON for `runRemoteTask` to read. Answers anything but a `POST` to a task path
 * with a 404. A request from another Lucid version runs nothing and starts nothing, and every
 * response names this version so the caller can say what to deploy.
 */
const handleRemoteTask = async (props: {
	request: Request;
	/** Starts or reuses the host. Called as part of the task, so a host that can't start reports why as the task's error. */
	getHost: () => Promise<LucidHost>;
	/** The invocation's environment, for runtimes that pass bindings per request. */
	env?: EnvironmentVariables;
	resources: LucidBuildResources;
	/** Asks the runtime to keep the task running after its caller leaves. Runtimes may limit how long, so a long task can still be cut short. */
	waitUntil?: (promise: Promise<unknown>) => void;
}): Promise<Response> => {
	const headers = {
		"Content-Type": constants.tasks.contentType,
		[constants.headers.version]: packageJson.version,
	};
	const { pathname } = new URL(props.request.url);
	if (
		props.request.method !== "POST" ||
		!pathname.startsWith(constants.tasks.path)
	) {
		return new Response(null, { status: 404, headers });
	}
	if (
		props.request.headers.get(constants.headers.version) !== packageJson.version
	) {
		return new Response(null, { status: 409, headers });
	}

	const name = pathname.slice(constants.tasks.path.length);
	const body = await props.request.text();

	const encoder = new TextEncoder();
	const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
	const writer = writable.getWriter();
	//* a caller that left reads nothing more, so its lines are dropped while the task carries on
	const send = (line: TaskStreamLine) =>
		writer
			.write(encoder.encode(`${JSON.stringify(line)}\n`))
			.catch(() => undefined);

	const running = (async () => {
		try {
			const result = await captureCliOutput(
				(stream, message) => void send({ type: "output", stream, message }),
				async () => {
					const input: unknown = JSON.parse(body);
					return runRuntimeTask({
						getHost: props.getHost,
						env: props.env,
						resources: props.resources,
						name,
						input,
					});
				},
			);
			await send({ type: "result", result });
		} catch (error) {
			await send({ type: "error", ...describeTaskError(error) });
		} finally {
			await writer.close().catch(() => undefined);
		}
	})();
	props.waitUntil?.(running);

	return new Response(readable, { headers });
};

export default handleRemoteTask;
