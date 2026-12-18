import {
	createAdminDocumentExtension,
	createLucidHost,
	handleHostRequest,
	handleRemoteTask,
	runRemoteTask,
} from "@lucidcms/core/runtime";
import type { EnvironmentVariables, LucidBuild } from "@lucidcms/core/types";
import { SCHEDULER_BINDING } from "../constants.js";
import type { CloudflareExecutionContext } from "../types.js";
import getSchedulerService from "../utils/get-scheduler-service.js";
import getTaskService from "../utils/get-task-service.js";
import adminShellExtension from "./admin-shell-extension.js";
import createHostCache from "./create-host-cache.js";
import durableObjectAgentRunner from "./durable-object-agent-runner.js";
import ensureScheduler from "./ensure-scheduler.js";
import getRuntimeContext from "./get-runtime-context.js";
import platformContextExtension from "./platform-context-extension.js";
import workersCache from "./workers-cache.js";
import workersScheduler from "./workers-scheduler.js";

/**
 * Shares a project's host across Worker events in this isolate, keeping bindings scoped to each
 * invocation. Writes wake the job scheduler when the Worker binds it, as Lucid does for primary
 * Workers and for deployed content Workers that name their primary Worker. Under `--remote` they
 * wake the deployed one through its Worker's scheduler service, plugin commands' writes included.
 * Without it, a command's task server leaves the scheduler to `lucidcms dev`.
 * Under `--remote`, a command's task server sends built-in tasks to the deployed Worker's task
 * service, which `handleTask` serves there, without starting its own host.
 */
const createWorkerHost = (build: LucidBuild, options?: { cache?: boolean }) => {
	const cache = createHostCache();
	const extensions = [
		platformContextExtension,
		build.admin
			? createAdminDocumentExtension(build.admin.html)
			: adminShellExtension,
	];

	const getHost = (
		env: EnvironmentVariables,
		ctx?: CloudflareExecutionContext,
	) =>
		cache.get(
			() =>
				createLucidHost({
					...build.host,
					env,
					runtimeContext: getRuntimeContext({
						compiled: build.dev === undefined,
						host: build.host.meta.host,
						pluginModules: build.pluginModules,
						sharedCache: options?.cache ? workersCache : undefined,
						//* under `--remote` writes wake the deployed scheduler through its service, but a
						//* command's task server leaves the local one to `lucidcms dev`, which shares its state
						scheduler:
							getSchedulerService(env) ||
							(SCHEDULER_BINDING in env && !build.dev?.taskServer)
								? workersScheduler
								: undefined,
					}),
					databaseScope: "invocation",
					adapterDefaults: { agentRunner: durableObjectAgentRunner },
					http: { extensions },
				}),
			ctx && ((promise) => ctx.waitUntil(promise)),
		);

	return {
		handle: async (
			request: Request,
			env: EnvironmentVariables,
			ctx?: CloudflareExecutionContext,
		) => {
			if (build.dev) {
				const service = build.dev.taskServer ? getTaskService(env) : undefined;
				const task = await build.dev.handleTask({
					request,
					//* a forwarded task never starts the local host
					getHost: () => getHost(env, ctx),
					dev: build.dev,
					resources: build.resources,
					env,
					forward:
						service && ((name, input) => runRemoteTask(service, name, input)),
				});
				if (task) {
					//* a command's task server stops once its task responds, so the wakes its writes
					//* sent have to land first
					await workersScheduler.settle();
					return task;
				}
			}

			const host = await getHost(env, ctx);
			//* not for commands' tasks, which may run before the database is migrated
			ensureScheduler(env, ctx);
			return handleHostRequest(host, { request, executionContext: ctx, env });
		},
		/** Runs a task the Worker's private task service received. A host that can't start reports why as the task's error. */
		handleTask: (
			request: Request,
			env: EnvironmentVariables,
			ctx?: CloudflareExecutionContext,
		) =>
			handleRemoteTask({
				request,
				getHost: () => getHost(env, ctx),
				env,
				resources: build.resources,
				waitUntil: ctx && ((promise) => ctx.waitUntil(promise)),
			}),
		createInvocation: async (
			env: EnvironmentVariables,
			ctx?: CloudflareExecutionContext,
		) => {
			const host = await getHost(env, ctx);
			return host.createInvocation({ env });
		},
		destroy: cache.destroy,
	};
};

export default createWorkerHost;
