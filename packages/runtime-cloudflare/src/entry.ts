import { isDevTaskRequest } from "@lucidcms/core/runtime";
import type { EnvironmentVariables, LucidBuild } from "@lucidcms/core/types";
import createAgentRunObject from "./services/create-agent-run-object.js";
import createSchedulerObject from "./services/create-scheduler-object.js";
import createTaskService from "./services/create-task-service.js";
import createWorkerHost from "./services/create-worker-host.js";
import ensureScheduler from "./services/ensure-scheduler.js";
import keepOutOfSharedCache from "./services/keep-out-of-shared-cache.js";
import wrapWorkerHandlers from "./services/wrap-worker-handlers.js";
import type {
	CloudflareExecutionContext,
	CloudflareHostedLucid,
	CloudflareWorkerHandler,
	QueueBatch,
} from "./types.js";
import getQueueRoute from "./utils/get-queue-route.js";

/** Settings the generated Worker entry passes from the runtime's options. */
type WorkerOptions = {
	/** Serves public media from Workers Cache, which the Worker's config turns on, and keeps other responses out of it. */
	cache?: boolean;
};

/** A Worker's `fetch`, such as the one a host's Worker module exports. */
type WorkerFetch = (
	request: Request,
	env: EnvironmentVariables,
	ctx: CloudflareExecutionContext,
) => Response | Promise<Response>;

type WorkerQueue = (
	batch: QueueBatch,
	env: EnvironmentVariables,
	ctx: CloudflareExecutionContext,
) => unknown;

/**
 * Creates the Worker, the agent run and job scheduler Durable Objects, and the private task
 * entrypoint, for the project's generated entry. The Worker's `fetch` serves the dev server's task
 * route only during development, so a deployed Worker runs tasks through the entrypoint alone.
 */
export const createWorker = (
	build: LucidBuild,
	handlers: Record<string, CloudflareWorkerHandler> = {},
	options: WorkerOptions = {},
) => {
	const host = createWorkerHost(build, options);

	return {
		worker: {
			...wrapWorkerHandlers(handlers, host.createInvocation),
			fetch: async (
				request: Request,
				env: EnvironmentVariables,
				ctx: CloudflareExecutionContext,
			) => {
				const response = await host.handle(request, env, ctx);
				return options.cache
					? keepOutOfSharedCache(request, response)
					: response;
			},
		},
		agentRun: createAgentRunObject(host.createInvocation),
		scheduler: createSchedulerObject(host.createInvocation, build),
		taskService: createTaskService(host.handleTask),
	};
};

/**
 * Adds Lucid's plugin handlers while preserving the host's own queues and other events, such as
 * its cron schedules. Runs the host's fetch with the platform context Lucid uses for forwarded
 * requests, and has every request, not only Lucid's routes, start the job scheduler.
 */
export const createHostedWorker = <
	HostWorker extends { fetch: WorkerFetch; queue?: WorkerQueue },
>(
	lucid: CloudflareHostedLucid,
	hostWorker: HostWorker,
	handlers: Record<string, CloudflareWorkerHandler> = {},
) => {
	const createInvocation = (
		env: EnvironmentVariables,
		ctx: CloudflareExecutionContext,
	) => lucid.createInvocation({ env, ctx });
	const lucidHandlers = wrapWorkerHandlers(handlers, createInvocation);
	const lucidQueue = lucidHandlers.queue;

	return {
		...hostWorker,
		...lucidHandlers,
		...(lucidQueue &&
			hostWorker.queue && {
				queue: (
					batch: QueueBatch,
					env: EnvironmentVariables,
					ctx: CloudflareExecutionContext,
				) => {
					if (getQueueRoute(env, batch.queue) !== undefined) {
						return lucidQueue(batch, env, ctx);
					}
					//* Preserve the host handler's `this` binding.
					return hostWorker.queue?.(batch, env, ctx);
				},
			}),
		fetch: (
			request: Request,
			env: EnvironmentVariables,
			ctx: CloudflareExecutionContext,
		) => {
			//* not for commands' tasks, which may run before the database is migrated
			const { dev } = lucid.build;
			if (!dev || !isDevTaskRequest(request, dev)) ensureScheduler(env, ctx);

			return lucid.withPlatform({ env, ctx }, () =>
				hostWorker.fetch(request, env, ctx),
			);
		},
	};
};

/** Creates the agent run Durable Object class for a host's Worker, which shares Lucid's hosted instance. */
export const createHostedAgentRun = (lucid: CloudflareHostedLucid) =>
	createAgentRunObject((env, ctx) => lucid.createInvocation({ env, ctx }));

/** Creates the job scheduler Durable Object class for a host's Worker, which shares Lucid's hosted instance. */
export const createHostedScheduler = (lucid: CloudflareHostedLucid) =>
	createSchedulerObject(
		(env, ctx) => lucid.createInvocation({ env, ctx }),
		lucid.build,
	);

/** Creates the private task service for a host's Worker, which shares Lucid's hosted instance. */
export const createHostedTaskService = (lucid: CloudflareHostedLucid) =>
	createTaskService((request, env, ctx) =>
		lucid.handleTask(request, { env, ctx }),
	);

export { default as createQueueHandler } from "./services/create-queue-handler.js";
// Primary Workers export the scheduler service directly, since it needs no Lucid instance.
export { default as LucidSchedulerService } from "./services/scheduler-service.js";
