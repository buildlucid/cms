import { LucidError } from "@lucidcms/core/runtime";
import type { LucidRole } from "@lucidcms/core/types";
import constants from "../constants.js";
import type { DeclaredWorkerConfig, LucidWorkerConfig } from "../types.js";
import type { normalizeCloudflareBindings } from "../utils/bindings.js";
import defaultResourceName from "../utils/default-resource-name.js";

/**
 * Lists the queues Lucid sends to and consumes, with the route each queue's messages take. Content Workers only send, so
 * theirs have no triggers.
 */
const getQueueConfig = (props: {
	name: string;
	role: LucidRole;
	bindings: Pick<
		ReturnType<typeof normalizeCloudflareBindings>,
		"queues" | "consumers"
	>;
	worker?: DeclaredWorkerConfig;
	remote?: boolean;
}): Pick<LucidWorkerConfig, "env" | "triggers"> & {
	routes: Record<string, string>;
} => {
	const { queues, consumers } = props.bindings;
	const env: LucidWorkerConfig["env"] = {};
	const triggers: LucidWorkerConfig["triggers"] = [];
	const routes: Record<string, string> = {};

	const queueConsumers = Object.entries(consumers).map(
		([consumerName, options]) => ({
			name: options.queueName ?? defaultResourceName(props.name, consumerName),
			route: consumerName,
			consumer: options.consumer,
		}),
	);

	if (queues) {
		const declared = props.worker?.env?.[queues.binding];
		const name =
			(declared && declared.type === "queue" ? declared.name : undefined) ??
			queues.queueName ??
			defaultResourceName(props.name, queues.binding);

		env[queues.binding] = {
			type: "queue",
			name,
			...(props.remote && { dev: { remote: true } }),
		};
		queueConsumers.unshift({
			name,
			route: constants.JOBS_QUEUE_ROUTE,
			consumer: queues.consumer,
		});
	}

	for (const { name, route, consumer } of queueConsumers) {
		const isDeclared = props.worker?.triggers?.some(
			(trigger) => trigger.type === "queue" && trigger.name === name,
		);

		if (props.role === "content" && isDeclared) {
			throw new LucidError({
				message: `Content role Workers don't consume Lucid's queues. Remove the "${name}" queue consumer from the Worker's triggers.`,
			});
		}
		if (Object.hasOwn(routes, name)) {
			throw new LucidError({
				message: `The "${name}" queue is used by both ${routes[name]} and ${route}. Give each its own queue.`,
			});
		}

		if (props.role !== "content" && !isDeclared) {
			triggers.push({ type: "queue", name, ...consumer });
		}
		routes[name] = route;
	}

	return { env, triggers, routes };
};

export default getQueueConfig;
