import type { EnvironmentVariables } from "@lucidcms/core/types";
import { WorkerEntrypoint } from "cloudflare:workers";
import type { SchedulerServiceStub } from "../types.js";
import getSchedulerObject from "../utils/get-scheduler-object.js";

/**
 * The Worker's private scheduler service, which `--remote` binds as the job scheduler so writes
 * made by local code wake the deployed one. It only wakes: planning stays with the deployed Worker.
 * Only service bindings reach it.
 */
class LucidSchedulerService
	extends WorkerEntrypoint<EnvironmentVariables>
	implements SchedulerServiceStub
{
	wake() {
		return getSchedulerObject(this.env).wake();
	}
}

export default LucidSchedulerService;
