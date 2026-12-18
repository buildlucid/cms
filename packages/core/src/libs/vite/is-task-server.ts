import type { PluginOption } from "vite";
import constants from "../../constants/constants.js";

/**
 * Checks for the plugin that names the Vite servers Lucid's commands start to run their tasks. Takes
 * resolved plugins, or a `config` hook's nested `plugins`, where the marker is never in a promise.
 */
const isTaskServer = (plugins: readonly PluginOption[] = []): boolean =>
	plugins.some((plugin) =>
		Array.isArray(plugin)
			? isTaskServer(plugin)
			: !!plugin &&
				"name" in plugin &&
				plugin.name === constants.dev.taskServerPlugin,
	);

export default isTaskServer;
