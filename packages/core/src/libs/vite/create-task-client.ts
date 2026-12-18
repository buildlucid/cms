import z from "zod";
import constants from "../../constants/constants.js";
import { LucidError } from "../../utils/errors/index.js";
import { restoreTaskError } from "../runtime/task-error.js";
import type {
	RuntimeTaskInput,
	RuntimeTaskName,
	RuntimeTaskResult,
} from "../runtime/tasks/index.js";

/** Runs a runtime task in a Lucid dev server's runtime and returns its result. */
export type RuntimeTaskClient = <Name extends RuntimeTaskName>(
	name: Name,
	input: RuntimeTaskInput<Name>,
) => Promise<RuntimeTaskResult<Name>>;

const taskErrorSchema = z.object({
	message: z.string(),
	stack: z.string().optional(),
});

/** Creates a client for the runtime tasks of the Lucid dev server at `origin`, authenticated with its plugin's token. */
const createTaskClient =
	(props: {
		origin: string;
		token: string;
		/** Stops waiting on tasks, such as when the server closes. */
		signal?: AbortSignal;
	}): RuntimeTaskClient =>
	async <Name extends RuntimeTaskName>(
		name: Name,
		input: RuntimeTaskInput<Name>,
	) => {
		const response = await fetch(
			new URL(`${constants.tasks.path}${name}`, props.origin),
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					[constants.dev.taskTokenHeader]: props.token,
				},
				body: JSON.stringify(input),
				signal: props.signal,
			},
		);
		if (!response.ok) {
			if (
				!response.headers.get("Content-Type")?.startsWith("application/json")
			) {
				throw new LucidError({ message: await response.text() });
			}

			throw restoreTaskError(taskErrorSchema.parse(await response.json()));
		}

		// The server runs this version's tasks, so its JSON holds the task's result, which is absent for tasks returning nothing.
		const body: { result?: unknown } = await response.json();
		return body.result as RuntimeTaskResult<Name>;
	};

export default createTaskClient;
