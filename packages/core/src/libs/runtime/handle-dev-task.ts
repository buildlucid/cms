import constants from "../../constants/constants.js";
import { LucidError } from "../../utils/errors/index.js";
import type { LucidHost } from "./create-lucid-host.js";
import isDevTaskRequest from "./is-dev-task-request.js";
import runRuntimeTask, { type RuntimeTaskForward } from "./run-runtime-task.js";
import { describeTaskError } from "./task-error.js";
import type {
	EnvironmentVariables,
	LucidBuildResources,
	LucidDevBuild,
} from "./types.js";

/**
 * Serves the dev server's task route for requests carrying its token, returning undefined for
 * other requests. Answers with the task's optional `result` as JSON, or its error with the stack
 * left out for a `LucidError`: 404 for a task Lucid doesn't have and 500 otherwise.
 */
const handleDevTask = async (props: {
	request: Request;
	/** Starts or reuses the host, only for a task that runs here rather than being forwarded. */
	getHost: () => Promise<LucidHost>;
	dev: LucidDevBuild;
	resources: LucidBuildResources;
	/** The invocation's environment, for runtimes that pass bindings per request. */
	env?: EnvironmentVariables;
	/** Runs tasks in the deployment instead, such as for a command's `--remote`, except those that always run locally. */
	forward?: RuntimeTaskForward;
}): Promise<Response | undefined> => {
	if (!isDevTaskRequest(props.request, props.dev)) return undefined;

	try {
		const result = await runRuntimeTask({
			getHost: props.getHost,
			env: props.env,
			resources: props.resources,
			name: new URL(props.request.url).pathname.slice(
				constants.tasks.path.length,
			),
			input: await props.request.json(),
			forward: props.forward,
		});
		return Response.json({ result });
	} catch (error) {
		return Response.json(describeTaskError(error), {
			status:
				error instanceof LucidError && error.error.status === 404 ? 404 : 500,
		});
	}
};

export default handleDevTask;
