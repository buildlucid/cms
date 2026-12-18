import packageJson from "../../../package.json" with { type: "json" };
import constants from "../../constants/constants.js";
import { LucidError } from "../../utils/errors/index.js";
import { printCliOutput } from "../cli/output.js";
import { restoreTaskError } from "./task-error.js";
import { taskStreamLineSchema } from "./task-stream.js";

/** What answers a deployment's task requests, such as a service binding to its private task entry. */
export type RemoteTaskService = {
	fetch: (request: Request) => Promise<Response>;
};

/**
 * Runs a task in a deployment through its private task entry, which `handleRemoteTask` serves.
 * Prints each line the task streams back as `cliLogger` would have here, on the same stream, and
 * resolves with its result, `undefined` for a task that returns nothing as when it runs locally, or
 * throws its error. When the deployment runs another Lucid version,
 * nothing runs and this throws, as that version's tasks may not take this version's input.
 */
const runRemoteTask = async (
	service: RemoteTaskService,
	name: string,
	input: unknown,
): Promise<unknown> => {
	const response = await service.fetch(
		//* service bindings ignore the origin, so any placeholder works
		new Request(new URL(`${constants.tasks.path}${name}`, "https://lucid"), {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				[constants.headers.version]: packageJson.version,
			},
			body: JSON.stringify(input),
		}),
	);

	const version = response.headers.get(constants.headers.version);
	if (version !== packageJson.version || !response.ok || !response.body) {
		await response.body?.cancel();
		throw new LucidError({
			message:
				version && version !== packageJson.version
					? `The deployed site runs Lucid ${version}, but this project has ${packageJson.version}. Deploy the project, then run the command again.`
					: `The deployed site couldn't run the task (HTTP ${response.status}). Check that the latest build is deployed, then run the command again.`,
		});
	}

	const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
	let buffered = "";
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;

			const lines = (buffered + value).split("\n");
			buffered = lines.pop() ?? "";

			for (const text of lines) {
				if (!text) continue;

				const line = taskStreamLineSchema.parse(JSON.parse(text));
				if (line.type === "output") printCliOutput(line.stream, line.message);
				else if (line.type === "result") return line.result;
				else throw restoreTaskError(line);
			}
		}
	} finally {
		await reader.cancel().catch(() => undefined);
	}

	throw new LucidError({
		message: "The deployed site's task ended without a result.",
	});
};

export default runRemoteTask;
