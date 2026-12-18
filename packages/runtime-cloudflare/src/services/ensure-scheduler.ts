import { logScopes } from "@lucidcms/core/extension";
import { logger } from "@lucidcms/core/runtime";
import type { EnvironmentVariables } from "@lucidcms/core/types";
import { SCHEDULER_BINDING } from "../constants.js";
import type { CloudflareExecutionContext } from "../types.js";
import getSchedulerObject from "../utils/get-scheduler-object.js";
import getSchedulerService from "../utils/get-scheduler-service.js";

let ensured = false;

/**
 * Once per isolate, has the job scheduler plan in the background when it has no alarm or runs a new
 * build: after a deploy, or if Cloudflare dropped its alarm. Workers without the scheduler binding,
 * such as content Workers that don't name their primary Worker or run locally, skip it, as does
 * `--remote`, which binds the deployed Worker's scheduler service: that Worker plans for itself.
 */
const ensureScheduler = (
	env: EnvironmentVariables,
	ctx?: CloudflareExecutionContext,
) => {
	if (ensured || !(SCHEDULER_BINDING in env) || getSchedulerService(env)) {
		return;
	}
	ensured = true;

	const ensuring = getSchedulerObject(env)
		.ensure()
		.catch((error: unknown) => {
			//* the isolate's next request tries again
			ensured = false;
			logger.error({
				message: "The job scheduler couldn't be started",
				scope: logScopes.scheduler,
				error,
			});
		});
	ctx?.waitUntil(ensuring);
};

export default ensureScheduler;
