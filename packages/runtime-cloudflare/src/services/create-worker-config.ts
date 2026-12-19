import type { WorkerConfig } from "@cloudflare/config";
import type { WorkerConfig as ParsedWorkerConfig } from "@cloudflare/vite-plugin";
import { LucidError } from "@lucidcms/core/runtime";
import type { LucidRole } from "@lucidcms/core/types";
import constants, {
	AGENT_RUNS_BINDING,
	AGENT_RUN_EXPORT,
	CACHE_BINDING,
	REQUEST_SIGNAL_DEFAULT_DATE,
	SCHEDULER_BINDING,
	SCHEDULER_EXPORT,
	SCHEDULER_SERVICE_EXPORT,
	TASKS_BINDING,
	TASK_SERVICE_EXPORT,
} from "../constants.js";
import type {
	CloudflareDurableObjectArtifact,
	CloudflareQueueBindingOptions,
	CloudflareRuntimeOptions,
} from "../types.js";
import { normalizeCloudflareBindings } from "../utils/bindings.js";
import defaultResourceName from "../utils/default-resource-name.js";

type WorkerEnv = NonNullable<ParsedWorkerConfig["env"]>;
/** Exports shared by the Vite plugin's config and `cloudflare.config.ts`. */
type LucidExports = Record<
	string,
	{ type: "durable-object"; storage: "sqlite" } | { type: "worker" }
>;
type WorkerTriggers = NonNullable<ParsedWorkerConfig["triggers"]>;
/** Lucid's Worker settings, which `mergeWorkerConfig` combines with the Worker's own. */
export type LucidWorkerConfig = Omit<ParsedWorkerConfig, "exports"> & {
	exports: LucidExports;
};
type QueueTrigger = Extract<WorkerTriggers[number], { type: "queue" }>;

/**
 * Adds Lucid's Worker settings without overriding declared settings. Content Workers omit the job
 * scheduler and Lucid's private services; `primaryWorker` names the Worker whose scheduler they wake.
 */
const createWorkerConfig = (props: {
	name: string;
	compatibilityDate: string;
	entrypoint: string;
	role: LucidRole;
	options?: CloudflareRuntimeOptions & {
		durableObjects?: CloudflareDurableObjectArtifact["custom"][];
	};
	/** Env variable names to declare as secrets, which Cloudflare requires at deploy. */
	secrets: string[];
	/** The Worker's own settings, from `cloudflare.config.ts` or the Cloudflare plugin's defaults. */
	worker?: Pick<
		WorkerConfig,
		"env" | "compatibilityFlags" | "triggers" | "cache"
	> & {
		exports?: Record<string, unknown>;
	};
	/** Builds the Worker to deploy, rather than for `lucidcms dev` or `lucidcms preview`. */
	deploy?: boolean;
	/** Connects Lucid's bindings to their deployed resources during development, for `--remote`. */
	remote?: boolean;
	/** The Worker is a command's task server, which `--remote` binds to the deployed Worker's task service. */
	taskServer?: boolean;
}): LucidWorkerConfig => {
	if (props.options?.cache && props.role === "content") {
		throw new LucidError({
			message:
				"The Cloudflare runtime's `cache` option isn't supported on content Workers yet.",
		});
	}

	const dev = props.remote ? { dev: { remote: true } } : {};
	const bindings = normalizeCloudflareBindings(props.options?.bindings);

	const workerEnv = props.worker?.env ?? {};
	const env: WorkerEnv = {};
	const triggers: WorkerTriggers = [];
	const queueRoutes: Record<string, string> = {};

	const addQueueTrigger = (trigger: QueueTrigger) => {
		if (props.role === "content") return;

		const declared = props.worker?.triggers?.some(
			(existing) => existing.type === "queue" && existing.name === trigger.name,
		);
		if (!declared) triggers.push(trigger);
	};

	const toQueueTrigger = (
		name: string,
		consumer: CloudflareQueueBindingOptions["consumer"],
	): QueueTrigger => ({
		type: "queue",
		name,
		...(consumer?.maxBatchSize !== undefined && {
			maxBatchSize: consumer.maxBatchSize,
		}),
		...(consumer?.maxRetries !== undefined && {
			maxRetries: consumer.maxRetries,
		}),
		...(consumer?.maxConcurrency !== undefined && {
			maxConcurrency: consumer.maxConcurrency,
		}),
	});

	const addQueueConsumer = (
		name: string,
		route: string,
		consumer: CloudflareQueueBindingOptions["consumer"],
	) => {
		if (
			props.role === "content" &&
			props.worker?.triggers?.some(
				(trigger) => trigger.type === "queue" && trigger.name === name,
			)
		) {
			throw new LucidError({
				message: `Content role Workers don't consume Lucid's queues. Remove the "${name}" queue consumer from the Worker's triggers.`,
			});
		}
		if (Object.hasOwn(queueRoutes, name)) {
			throw new LucidError({
				message: `The "${name}" queue is used by both ${queueRoutes[name]} and ${route}. Give each its own queue.`,
			});
		}

		addQueueTrigger(toQueueTrigger(name, consumer));
		queueRoutes[name] = route;
	};

	const addBinding = (name: string, binding: WorkerEnv[string]) => {
		const declared = workerEnv[name];
		if (!(name in workerEnv)) {
			env[name] = binding;
		} else if (
			props.remote &&
			declared &&
			(declared.type === "kv" ||
				declared.type === "r2" ||
				declared.type === "queue" ||
				declared.type === "images" ||
				declared.type === "send-email")
		) {
			env[name] = { ...declared, dev: { ...declared.dev, remote: true } };
		}
	};

	for (const name of props.secrets) addBinding(name, { type: "secret" });
	addBinding(constants.ASSETS_BINDING, { type: "assets" });

	const exports: LucidExports = {};
	addBinding(AGENT_RUNS_BINDING, {
		type: "durable-object",
		worker: props.name,
		exportName: AGENT_RUN_EXPORT,
	});
	if (!props.worker?.exports?.[AGENT_RUN_EXPORT]) {
		exports[AGENT_RUN_EXPORT] = { type: "durable-object", storage: "sqlite" };
	}

	const schedulerWorker =
		props.role === "content" ? props.options?.primaryWorker : props.name;
	if (props.remote) {
		if (
			SCHEDULER_BINDING in workerEnv ||
			props.worker?.exports?.[SCHEDULER_EXPORT]
		) {
			throw new LucidError({
				message: `Cannot connect "${SCHEDULER_BINDING}" with --remote. Remove the job scheduler's binding and its "${SCHEDULER_EXPORT}" export from ${constants.CONFIG_FILE}, as Lucid adds them.`,
			});
		}
		if (schedulerWorker) {
			addBinding(SCHEDULER_BINDING, {
				type: "worker",
				worker: schedulerWorker,
				exportName: SCHEDULER_SERVICE_EXPORT,
				...dev,
			});
		}
	} else if (props.role !== "content") {
		addBinding(SCHEDULER_BINDING, {
			type: "durable-object",
			worker: props.name,
			exportName: SCHEDULER_EXPORT,
		});
		if (!props.worker?.exports?.[SCHEDULER_EXPORT]) {
			exports[SCHEDULER_EXPORT] = { type: "durable-object", storage: "sqlite" };
		}
	} else if (props.options?.primaryWorker && props.deploy) {
		addBinding(SCHEDULER_BINDING, {
			type: "durable-object",
			worker: props.options.primaryWorker,
			exportName: SCHEDULER_EXPORT,
		});
	}

	if (props.role !== "content") {
		if (props.remote && props.options?.cache) {
			if (CACHE_BINDING in workerEnv || CACHE_BINDING in env) {
				throw new LucidError({
					message: `\`${CACHE_BINDING}\` is reserved for Lucid's remote cache purges. Rename the binding or secret that uses it.`,
				});
			}
			addBinding(CACHE_BINDING, { type: "worker", worker: props.name, ...dev });
		}
		if (props.remote && props.taskServer) {
			addBinding(TASKS_BINDING, {
				type: "worker",
				worker: props.name,
				exportName: TASK_SERVICE_EXPORT,
				...dev,
			});
		}
		for (const service of [SCHEDULER_SERVICE_EXPORT, TASK_SERVICE_EXPORT]) {
			if (!props.worker?.exports?.[service]) {
				exports[service] = { type: "worker" };
			}
		}
	}

	for (const object of props.options?.durableObjects ?? []) {
		const { binding, exportName, worker, service } = object;
		if (props.remote) {
			// oxlint-disable-next-line lucid/comments -- local workerd quirk
			// Only service bindings can reach a deployed Durable Object from local workerd.
			if (!service || binding in workerEnv) {
				throw new LucidError({
					message: `Cannot connect "${binding}" with --remote. The adapter needs its own binding and a deployed service entrypoint.`,
				});
			}
			addBinding(binding, {
				type: "worker",
				worker: worker ?? props.name,
				exportName: service,
				...dev,
			});
		} else {
			addBinding(binding, {
				type: "durable-object",
				exportName,
				worker: worker ?? props.name,
			});
		}
		if (worker) continue;
		if (!props.worker?.exports?.[exportName]) {
			exports[exportName] = { type: "durable-object", storage: "sqlite" };
		}
		if (service && !props.worker?.exports?.[service]) {
			exports[service] = { type: "worker" };
		}
	}

	if (bindings.kv) {
		const { binding, namespaceId, service } = bindings.kv;
		const declared = workerEnv[binding];
		if (
			props.remote &&
			service &&
			!namespaceId &&
			(!declared || (declared.type === "kv" && !declared.id))
		) {
			env[binding] = {
				type: "worker",
				worker: props.name,
				exportName: service.exportName,
				props: { binding },
				...dev,
			};
		} else {
			addBinding(binding, {
				type: "kv",
				...(namespaceId && { id: namespaceId }),
				...dev,
			});
		}
		if (service && !props.worker?.exports?.[service.exportName]) {
			exports[service.exportName] = { type: "worker" };
		}
	}

	if (bindings.r2) {
		addBinding(bindings.r2.binding, {
			type: "r2",
			name:
				bindings.r2.bucketName ??
				defaultResourceName(props.name, bindings.r2.binding),
			...dev,
		});
	}

	if (bindings.queues) {
		const declared = workerEnv[bindings.queues.binding];
		const name =
			(declared && declared.type === "queue" ? declared.name : undefined) ??
			bindings.queues.queueName ??
			defaultResourceName(props.name, bindings.queues.binding);

		addBinding(bindings.queues.binding, { type: "queue", name, ...dev });
		addQueueConsumer(
			name,
			constants.JOBS_QUEUE_ROUTE,
			bindings.queues.consumer,
		);
	}

	for (const [consumerName, options] of Object.entries(bindings.consumers)) {
		addQueueConsumer(
			options.queueName ?? defaultResourceName(props.name, consumerName),
			consumerName,
			options.consumer,
		);
	}

	if (bindings.images) {
		addBinding(bindings.images.binding, { type: "images", ...dev });
	}

	if (bindings.email) {
		addBinding(bindings.email.binding, {
			type: "send-email",
			...(bindings.email.allowedSenderAddresses && {
				allowedSenderAddresses: bindings.email.allowedSenderAddresses,
			}),
			...dev,
		});
	}

	if (props.role !== "content" && Object.keys(queueRoutes).length > 0) {
		if (
			constants.QUEUE_ROUTES_BINDING in workerEnv ||
			constants.QUEUE_ROUTES_BINDING in env
		) {
			throw new LucidError({
				message: `\`${constants.QUEUE_ROUTES_BINDING}\` is reserved for Lucid's queue routing. Rename the binding or secret that uses it.`,
			});
		}
		env[constants.QUEUE_ROUTES_BINDING] = {
			type: "json",
			value: queueRoutes,
		};
	}

	const declaredFlags = [
		...(props.options?.worker?.compatibilityFlags ?? []),
		...(props.worker?.compatibilityFlags ?? []),
	];
	// oxlint-disable-next-line lucid/comments -- older compatibility dates keep invocations running
	// A request's invocation also ends when its client leaves; before this compatibility date it isn't the default.
	const requestSignal =
		props.compatibilityDate < REQUEST_SIGNAL_DEFAULT_DATE &&
		!declaredFlags.includes("disable_request_signal");

	return {
		name: props.name,
		compatibilityDate: props.compatibilityDate,
		compatibilityFlags: Array.from(
			new Set([
				...(props.options?.worker?.compatibilityFlags ?? []),
				"nodejs_compat",
				...(requestSignal ? ["enable_request_signal"] : []),
			]),
		).filter((flag) => !props.worker?.compatibilityFlags?.includes(flag)),
		entrypoint: props.entrypoint,
		env,
		exports,
		triggers,
		...(props.options?.cache && {
			cache: { ...props.worker?.cache, enabled: true },
		}),
	};
};

export default createWorkerConfig;
