import { isDevTaskRequest } from "@lucidcms/core/runtime";
import type { EnvironmentVariables, LucidBuild } from "@lucidcms/core/types";
import createAgentRunObject from "./services/create-agent-run-object.js";
import createSchedulerObject from "./services/create-scheduler-object.js";
import createTaskService from "./services/create-task-service.js";
import createWorkerHost from "./services/create-worker-host.js";
import ensureScheduler from "./services/ensure-scheduler.js";
import handlePlatformRequest from "./services/handle-platform-request.js";
import keepOutOfSharedCache from "./services/keep-out-of-shared-cache.js";
import { lucidPurgeCache } from "./services/workers-cache.js";
import wrapWorkerHandlers from "./services/wrap-worker-handlers.js";
import type {
	CloudflareExecutionContext,
	CloudflareHostedLucid,
	CloudflarePlatform,
	CloudflareWorkerHandler,
	QueueBatch,
} from "./types.js";
import getQueueRoute from "./utils/get-queue-route.js";

/** Settings the generated Worker entry passes from the runtime's options. */
type WorkerOptions = {
	/** Serves approved public responses from Workers Cache. */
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
 * entrypoint for the project's generated entry. Deployed tasks require a service binding or a
 * private platform dispatch. Only the dev server accepts tasks over its local HTTP route.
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
			...(options.cache && { lucidPurgeCache }),
			fetch: async (
				request: Request,
				env: EnvironmentVariables,
				ctx: CloudflareExecutionContext,
			) => {
				const operation = handlePlatformRequest(
					request,
					env,
					ctx,
					host.handleTask,
				);
				if (operation) return operation;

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
		...(lucid.cache && { lucidPurgeCache }),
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
					return hostWorker.queue?.(batch, env, ctx);
				},
			}),
		fetch: async (
			request: Request,
			env: EnvironmentVariables,
			ctx: CloudflareExecutionContext,
		) => {
			const operation = handlePlatformRequest(
				request,
				env,
				ctx,
				(request, env, ctx) => lucid.handleTask(request, { env, ctx }),
			);
			if (operation) return operation;

			const { dev } = lucid.build;
			if (!dev || !isDevTaskRequest(request, dev)) ensureScheduler(env, ctx);

			const platform: CloudflarePlatform = { env, ctx };
			const response = await lucid.withPlatform(platform, () =>
				hostWorker.fetch(request, env, ctx),
			);
			if (!lucid.cache && !platform.forwarded) return response;
			return keepOutOfSharedCache(
				request,
				response,
				platform.forwarded
					? "lucid"
					: platform.skipPageCache
						? "disabled"
						: "host",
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
export { default as LucidSchedulerService } from "./services/scheduler-service.js";
