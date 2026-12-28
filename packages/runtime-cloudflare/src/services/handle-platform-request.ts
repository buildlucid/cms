import type { EnvironmentVariables } from "@lucidcms/core/types";
import { HOSTED_DATABASE_BINDING, PLATFORM_BINDING } from "../constants.js";
import type { CloudflareExecutionContext, TaskHandler } from "../types.js";
import getSchedulerObject from "../utils/get-scheduler-object.js";
import isRecord from "../utils/is-record.js";

/** Only the dispatcher's invocation props select a private operation. Public HTTP input never does. */
const handlePlatformRequest = (
	request: Request,
	env: EnvironmentVariables,
	ctx: CloudflareExecutionContext,
	handleTask: TaskHandler,
) => {
	if (!(PLATFORM_BINDING in env) || !isRecord(ctx.props)) return;
	const { lucid, database } = ctx.props;
	if (lucid === undefined) return;

	if (request.method === "POST") {
		if (lucid === "scheduler") {
			return getSchedulerObject(env)
				.ensure()
				.then(() => new Response(null, { status: 204 }));
		}
		if (lucid === "task" && database) {
			return handleTask(
				request,
				{ ...env, [HOSTED_DATABASE_BINDING]: database },
				ctx,
			);
		}
	}

	return new Response(null, { status: 404 });
};

export default handlePlatformRequest;
