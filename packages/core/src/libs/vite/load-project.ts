import path from "node:path";
import getConfigPath from "../config/get-config-path.js";
import loadConfigFile from "../config/load-config-file.js";
import prepareTranslations from "../i18n/prepare-translations.js";
import collectRuntimeArtifacts from "./collect-runtime-artifacts.js";
import listEnvVariables from "./list-env-variables.js";
import loadRuntimeIntegration from "./load-runtime-integration.js";
import resolveEnvMode from "./resolve-env-mode.js";
import type { LucidViteProject, RuntimeViteIntegration } from "./types.js";

/**
 * Loads the config and the runtime's Vite integration in Node, for Vite, `typegen` and helpers such as Cloudflare's. Env
 * values the project's schema rejects don't fail here, as the host checks them when it starts.
 * @param configPath Defaults to the nearest `lucid.config.*` at or above the working directory.
 * @param mode Defaults to `production` when `NODE_ENV` is `production`, and to `development` otherwise.
 */
const loadProject = async (configPath?: string, mode?: string) => {
	const resolvedPath = path.resolve(configPath ?? getConfigPath(process.cwd()));
	const projectRoot = path.dirname(resolvedPath);

	let integration: RuntimeViteIntegration | undefined;
	const loaded = await loadConfigFile({
		path: resolvedPath,
		collectConfigDependencies: true,
		validateEnvSchema: false,
		processConfigOptions: { mode: "build" },
		loadEnv: async (adapter) => {
			integration = await loadRuntimeIntegration(adapter, projectRoot);
			return integration.loadEnv?.({
				adapter,
				projectRoot,
				mode: resolveEnvMode(mode),
			});
		},
	});

	const [runtimeIntegration, translations, artifacts] = await Promise.all([
		integration ?? loadRuntimeIntegration(loaded.adapter, projectRoot),
		prepareTranslations({
			config: loaded.config,
			files: loaded.resources.files.translations,
		}),
		collectRuntimeArtifacts(loaded),
	]);

	const project: LucidViteProject = {
		...loaded,
		...translations,
		envVariables: listEnvVariables(loaded.envSchema),
		artifacts,
	};

	return { project, integration: runtimeIntegration };
};

export default loadProject;
