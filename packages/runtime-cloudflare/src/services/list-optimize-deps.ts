import { createRequire } from "node:module";
import type { LucidViteProject } from "@lucidcms/core/vite";
import { normalizePath } from "vite";

/** Lists what the Worker imports before Vite starts, because finding more later restarts a Worker that can't recover on a first run. */
const listOptimizeDeps = (project: LucidViteProject, modules: string[]) => {
	const { resolve } = createRequire(project.configPath);
	const files = modules.map((specifier) => ({
		specifier,
		path: resolve(specifier),
	}));
	return {
		entries: [
			project.configPath,
			...project.resources.files.migrations.map(({ path }) => path),
			...project.resources.files.seeds.map(({ path }) => path),
			...files.map(({ path }) => path),
		],
		include: files
			.filter(({ path }) => normalizePath(path).includes("/node_modules/"))
			.map(({ specifier }) => specifier),
	};
};

export default listOptimizeDeps;
