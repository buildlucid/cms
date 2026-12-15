import path from "node:path";
import type { InlineConfig, LogLevel } from "vite";
import lucid, {
	createLucidPlugins,
	type LoadedProject,
} from "../../vite/lucid.js";
import type { LucidViteOptions } from "../../vite/types.js";
import createViteLogger from "./create-vite-logger.js";

/** Preview resolves its production project once, before starting the task server. */
export type ProjectSource =
	| { configPath: string }
	| { previewProject: LoadedProject };

/** Creates a standalone Vite app without loading `vite.config.*`. */
const createViteConfig = (
	options: ProjectSource &
		Pick<
			LucidViteOptions,
			"remote" | "tunnel" | "prepare" | "preview" | "admin"
		> & {
			mode: string;
			/** The level of Vite's own messages. */
			logLevel?: LogLevel;
		},
): InlineConfig => {
	const preview = "previewProject" in options;
	return {
		root: preview
			? options.previewProject.project.projectRoot
			: path.dirname(options.configPath),
		configFile: false,
		mode: options.mode,
		// Vite's build reporter reads the level from the config rather than the logger.
		logLevel: options.logLevel,
		customLogger: createViteLogger(options.logLevel),
		plugins: [
			preview
				? createLucidPlugins(options.previewProject, options)
				: lucid(options),
		],
	};
};

export default createViteConfig;
