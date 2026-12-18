import type { EnvironmentVariables } from "@lucidcms/core/types";
import { WorkerEntrypoint } from "cloudflare:workers";
import type { CloudflareExecutionContext, TaskServiceStub } from "../types.js";

/**
 * Creates the class Cloudflare constructs for the Worker's private task service, which runs
 * Lucid's tasks in the deployed Worker with its own code, config and secrets, for commands run
 * with `--remote`. Only service bindings reach it: the Worker's public `fetch` never serves tasks.
 * It doesn't start the job scheduler, as a task may run before the database is migrated.
 */
const createTaskService = (
	handleTask: (
		request: Request,
		env: EnvironmentVariables,
		ctx: CloudflareExecutionContext,
	) => Promise<Response>,
): new (...args: never[]) => TaskServiceStub =>
	class LucidTaskService
		extends WorkerEntrypoint<EnvironmentVariables>
		implements TaskServiceStub
	{
		fetch(request: Request) {
			return handleTask(request, this.env, this.ctx);
		}
	};

export default createTaskService;
