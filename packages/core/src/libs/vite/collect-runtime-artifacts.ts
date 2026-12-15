import { LucidError } from "../../utils/errors/index.js";
import type { LoadConfigResult } from "../config/load-config-file.js";
import { isDatabaseAdapterFactory } from "../runtime/resolve-database-adapter.js";
import type { RuntimeArtifactCustom } from "../runtime/types.js";

/** Collects the active runtime's requirements once, in database then plugin order. */
const collectRuntimeArtifacts = async ({
	adapter,
	definition,
	config,
	configPath,
	projectRoot,
	env = {},
}: LoadConfigResult): Promise<RuntimeArtifactCustom[]> => {
	const supported = adapter.artifactTypes;
	if (!supported?.length) return [];

	const artifacts: RuntimeArtifactCustom[] = [];
	const db = await definition.db;
	if (isDatabaseAdapterFactory(db) && db.hooks?.runtime) {
		const provider = db.hooks.runtime;
		artifacts.push(
			...(typeof provider === "function" ? await provider(env) : provider),
		);
	}

	for (const plugin of config.plugins) {
		if (!plugin.hooks?.runtime) continue;
		try {
			const result = await plugin.hooks.runtime({
				env,
				definition,
				paths: { configPath, projectRoot },
			});
			if (result.artifacts) artifacts.push(...result.artifacts);
		} catch (error) {
			if (error instanceof LucidError) throw error;
			throw new LucidError({
				scope: plugin.key,
				message: `Runtime hook failed for the ${plugin.key} plugin.`,
				cause: error,
			});
		}
	}

	return artifacts.filter((artifact) => supported.includes(artifact.type));
};

export default collectRuntimeArtifacts;
