import type { WorkerConfig } from "@cloudflare/config";
import { LucidError } from "@lucidcms/core/runtime";
import { loadLucidProject } from "@lucidcms/core/vite";
import constants from "../constants.js";
import isCloudflareAdapter from "../utils/is-cloudflare-adapter.js";
import createWorkerConfig from "./create-worker-config.js";
import getWorkerSecrets from "./get-worker-secrets.js";
import mergeWorkerConfig from "./merge-worker-config.js";
import resolveWorkerArtifacts from "./resolve-worker-artifacts.js";

/** Loads the Lucid project and adds its required settings for `withLucid`, wrapping the host's Worker entry and preserving the Worker's own settings. */
const resolveLucidWorker = async (
	worker: WorkerConfig,
	options?: { configPath?: string },
): Promise<WorkerConfig> => {
	const { project } = await loadLucidProject(options?.configPath);
	const { adapter } = project;
	if (!isCloudflareAdapter(adapter)) {
		throw new LucidError({
			message: "`withLucid` needs the Cloudflare runtime in lucid.config.*.",
		});
	}

	//* Lucid can only keep its own responses out of the cache, not the framework's pages
	if (adapter.getOptions()?.cache) {
		throw new LucidError({
			message:
				"The Cloudflare runtime's `cache` option isn't supported with a framework host yet.",
		});
	}

	if (
		worker.entrypoint !== undefined &&
		typeof worker.entrypoint !== "string"
	) {
		throw new LucidError({
			message:
				"`withLucid`'s `entrypoint` names the module of a custom Worker for Lucid to wrap.",
		});
	}

	// Lucid's entry adds Lucid's events around the host's Worker, or a custom one named in its query.
	const params = new URLSearchParams();
	if (worker.entrypoint) params.set("entry", worker.entrypoint);
	// Cloudflare delivers a shared schedule once, even when both handlers need the tick.
	if (
		worker.triggers?.some(
			(trigger) =>
				trigger.type === "scheduled" &&
				trigger.schedule === constants.JOB_SCHEDULER_CRON,
		)
	) {
		params.set("sharedCron", "1");
	}
	const entrypoint = params.size
		? `${constants.HOSTED_WORKER_ENTRY}?${params}`
		: constants.HOSTED_WORKER_ENTRY;
	const lucid = createWorkerConfig({
		name: worker.name,
		compatibilityDate: worker.compatibilityDate,
		entrypoint,
		role: project.config.role,
		options: resolveWorkerArtifacts(
			project.artifacts,
			adapter.getOptions(),
			project.config.role,
		).options,
		// The host's adapter reads this file for its dev server and builds, which run under `NODE_ENV=production`.
		secrets: getWorkerSecrets(project, {
			deploy: process.env.NODE_ENV === "production",
		}),
		worker,
	});
	return mergeWorkerConfig(worker, lucid);
};

export default resolveLucidWorker;
