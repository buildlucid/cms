import type { LoadedPluginCli } from "../plugins/load-plugin-clis.js";
import type { LucidPluginVite } from "../plugins/types.js";
import resolveEnvMode from "./resolve-env-mode.js";
import type { LucidViteOptions, LucidViteProject } from "./types.js";

/** A plugin's addition to the project's Vite app. */
export type PluginVite = LucidPluginVite & { key: string };

/** Calls plugins' CLI `vite` hooks in registration order, for `lucid()` to add their Vite plugins and server modules. */
const loadPluginVite = async (props: {
	project: LucidViteProject;
	clis: LoadedPluginCli[];
	options?: LucidViteOptions;
}): Promise<PluginVite[]> => {
	const additions: PluginVite[] = [];
	const command = props.options?.command;

	for (const { key, cli } of props.clis) {
		const vite = await cli.hooks?.vite?.({
			config: props.project.config,
			projectRoot: props.project.projectRoot,
			configEnv: command
				? {
						command: command === "preview" ? "serve" : command,
						mode: resolveEnvMode(props.options?.mode),
						isPreview: command === "preview",
						isSsrBuild: false,
					}
				: undefined,
			runtime: props.project.adapter.key,
			publicFiles: props.project.resources.files.public,
		});
		if (!vite) continue;
		if (command === "serve" && vite.configDependencies) {
			props.project.configDependencies.push(...vite.configDependencies);
		}
		additions.push({ key, ...vite });
	}

	return additions;
};

export default loadPluginVite;
