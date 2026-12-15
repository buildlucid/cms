import { LucidError } from "@lucidcms/core/runtime";
import type { LucidRole, RuntimeArtifactCustom } from "@lucidcms/core/types";
import constants from "../constants.js";
import type {
	CloudflareBindingsArtifact,
	CloudflareRuntimeOptions,
} from "../types.js";
import { mergeCloudflareBindings } from "../utils/bindings.js";
import isRecord from "../utils/is-record.js";
import renderWorkerHandlers from "./render-worker-handlers.js";

const isBindingsArtifact = (
	artifact: RuntimeArtifactCustom,
): artifact is CloudflareBindingsArtifact =>
	artifact.type === constants.BINDINGS_ARTIFACT_TYPE &&
	isRecord(artifact.custom);

/** Resolves bindings and event handlers together so the Worker can route every declared consumer. */
const resolveWorkerArtifacts = (
	artifacts: RuntimeArtifactCustom[],
	options: CloudflareRuntimeOptions | undefined,
	role: LucidRole,
) => {
	const bindings = mergeCloudflareBindings(
		...artifacts
			.filter(isBindingsArtifact)
			.map((artifact) => artifact.custom.bindings),
		options?.bindings,
	);
	const handlers = renderWorkerHandlers(artifacts);
	if (role !== "content") {
		const consumers = new Set(Object.keys(bindings?.consumers ?? {}));
		if (bindings?.queues) consumers.add(constants.JOBS_QUEUE_ROUTE);
		for (const name of consumers) {
			if (!handlers.queues.has(name)) {
				throw new LucidError({
					message: `The "${name}" queue has no Worker handler.`,
				});
			}
		}
		for (const name of handlers.queues) {
			if (!consumers.has(name)) {
				throw new LucidError({
					message: `The "${name}" queue handler has no matching consumer.`,
				});
			}
		}
	}
	return { options: { ...options, bindings }, handlers };
};

export default resolveWorkerArtifacts;
