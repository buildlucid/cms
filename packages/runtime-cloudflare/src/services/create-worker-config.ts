import { LucidError } from "@lucidcms/core/runtime";
import type { LucidRole } from "@lucidcms/core/types";
import constants, {
	AGENT_RUNS_BINDING,
	AGENT_RUN_EXPORT,
	CACHE_BINDING,
	REQUEST_SIGNAL_DEFAULT_DATE,
	TASKS_BINDING,
	TASK_SERVICE_EXPORT,
} from "../constants.js";
import type {
	CloudflareDurableObjectArtifact,
	CloudflareRuntimeOptions,
	DeclaredWorkerConfig,
	LucidWorkerConfig,
} from "../types.js";
import { normalizeCloudflareBindings } from "../utils/bindings.js";
import defaultResourceName from "../utils/default-resource-name.js";
import getQueueConfig from "./get-queue-config.js";
import getSchedulerConfig from "./get-scheduler-config.js";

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
	worker?: DeclaredWorkerConfig;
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
	const env: LucidWorkerConfig["env"] = {};
	const exports: LucidWorkerConfig["exports"] = {};

	const addBinding = (
		name: string,
		binding: LucidWorkerConfig["env"][string],
	) => {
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

	const addReservedBinding = (
		name: string,
		purpose: string,
		binding: LucidWorkerConfig["env"][string],
	) => {
		if (name in workerEnv || name in env) {
			throw new LucidError({
				message: `\`${name}\` is reserved for Lucid's ${purpose}. Rename the binding or secret that uses it.`,
			});
		}
		env[name] = binding;
	};

	const addExport = (
		name: string,
		value: LucidWorkerConfig["exports"][string],
	) => {
		if (!props.worker?.exports?.[name]) exports[name] = value;
	};

	for (const name of props.secrets) addBinding(name, { type: "secret" });
	addBinding(constants.ASSETS_BINDING, { type: "assets" });

	addBinding(AGENT_RUNS_BINDING, {
		type: "durable-object",
		worker: props.name,
		exportName: AGENT_RUN_EXPORT,
	});
	addExport(AGENT_RUN_EXPORT, { type: "durable-object", storage: "sqlite" });

	const scheduler = getSchedulerConfig({
		...props,
		primaryWorker: props.options?.primaryWorker,
	});
	for (const [name, binding] of Object.entries(scheduler.env)) {
		addBinding(name, binding);
	}
	for (const [name, value] of Object.entries(scheduler.exports)) {
		addExport(name, value);
	}

	if (props.role !== "content") {
		addExport(TASK_SERVICE_EXPORT, { type: "worker" });
		if (props.remote && props.options?.cache) {
			addReservedBinding(CACHE_BINDING, "remote cache purges", {
				type: "worker",
				worker: props.name,
				...dev,
			});
		}
		if (props.remote && props.taskServer) {
			addBinding(TASKS_BINDING, {
				type: "worker",
				worker: props.name,
				exportName: TASK_SERVICE_EXPORT,
				...dev,
			});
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
		addExport(exportName, { type: "durable-object", storage: "sqlite" });
		if (service) addExport(service, { type: "worker" });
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
		if (service) addExport(service.exportName, { type: "worker" });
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

	const queues = getQueueConfig({ ...props, bindings });
	for (const [name, binding] of Object.entries(queues.env)) {
		addBinding(name, binding);
	}
	if (props.role !== "content" && Object.keys(queues.routes).length > 0) {
		addReservedBinding(constants.QUEUE_ROUTES_BINDING, "queue routing", {
			type: "json",
			value: queues.routes,
		});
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
		triggers: queues.triggers,
		...(props.options?.cache && {
			cache: { ...props.worker?.cache, enabled: true },
		}),
	};
};

export default createWorkerConfig;
