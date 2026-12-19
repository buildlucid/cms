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

	const entrypoint = worker.entrypoint
		? `${constants.HOSTED_WORKER_ENTRY}?${new URLSearchParams({ entry: worker.entrypoint })}`
		: constants.HOSTED_WORKER_ENTRY;
	const deploy = process.env.NODE_ENV === "production";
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
		secrets: getWorkerSecrets(project, { deploy }),
		worker,
		deploy,
	});
	return mergeWorkerConfig(worker, lucid);
};

export default resolveLucidWorker;
