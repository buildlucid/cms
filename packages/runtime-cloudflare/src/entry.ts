import type { EnvironmentVariables, LucidBuild } from "@lucidcms/core/types";
import createAgentRunObject from "./services/create-agent-run-object.js";
import createScheduledHandler, {
	type ScheduleOwner,
	type WorkerScheduled,
} from "./services/create-scheduled-handler.js";
import createWorkerHost from "./services/create-worker-host.js";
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

/** Creates the Worker and agent run Durable Object for the project's generated entry. */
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
			scheduled: createScheduledHandler(host.createInvocation),
		},
		agentRuns: createAgentRunObject(host.createInvocation),
	};
};

/**
 * Adds Lucid's scheduled and plugin handlers while preserving the host's own queues and schedules.
 * Runs the host's fetch with the platform context Lucid uses for forwarded requests.
 */
export const createHostedWorker = (
	lucid: CloudflareHostedLucid,
	hostWorker: {
		fetch: WorkerFetch;
		queue?: WorkerQueue;
		scheduled?: WorkerScheduled;
	},
	handlers: Record<string, CloudflareWorkerHandler> = {},
	schedule: ScheduleOwner = "lucid",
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
		) =>
			lucid.withPlatform({ env, ctx }, () =>
				hostWorker.fetch(request, env, ctx),
			),
		scheduled: createScheduledHandler(createInvocation, {
			worker: hostWorker,
			schedule,
		}),
	};
};

/** Creates the agent run Durable Object class for a host's Worker, which shares Lucid's hosted instance. */
export const createHostedAgentRuns = (lucid: CloudflareHostedLucid) =>
	createAgentRunObject((env, ctx) => lucid.createInvocation({ env, ctx }));

export { default as createQueueHandler } from "./services/create-queue-handler.js";
