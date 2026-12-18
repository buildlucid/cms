import { LucidError } from "@lucidcms/core/runtime";
import type { LucidRole, RuntimeArtifactCustom } from "@lucidcms/core/types";
import constants from "../constants.js";
import type {
	CloudflareBindingsArtifact,
	CloudflareDurableObjectArtifact,
	CloudflareRuntimeOptions,
} from "../types.js";
import { mergeCloudflareBindings } from "../utils/bindings.js";
import isRecord from "../utils/is-record.js";
import renderWorkerModules from "./render-worker-modules.js";

const isBindingsArtifact = (
	artifact: RuntimeArtifactCustom,
): artifact is CloudflareBindingsArtifact =>
	artifact.type === constants.BINDINGS_ARTIFACT_TYPE &&
	isRecord(artifact.custom);

const isDurableObjectArtifact = (
	artifact: RuntimeArtifactCustom,
): artifact is CloudflareDurableObjectArtifact =>
	artifact.type === constants.DURABLE_OBJECT_ARTIFACT_TYPE &&
	isRecord(artifact.custom) &&
	typeof artifact.custom.binding === "string" &&
	typeof artifact.custom.exportName === "string" &&
	(artifact.custom.service === undefined ||
		typeof artifact.custom.service === "string") &&
	(typeof artifact.custom.module === "string" ||
		typeof artifact.custom.worker === "string");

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
	const durableObjects = artifacts
		.filter(isDurableObjectArtifact)
		.map(({ custom }) => custom);
	const service =
		typeof bindings?.kv === "object" ? bindings.kv.service : undefined;
	const handlers = renderWorkerModules(
		artifacts,
		durableObjects,
		service ? [service] : [],
	);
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
	return { options: { ...options, bindings, durableObjects }, handlers };
};

export default resolveWorkerArtifacts;
