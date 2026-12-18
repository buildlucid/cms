import type { LucidResourceModule } from "../types.js";

/** Imports project files through the server environment, pairing each module with its path. */
const loadResourceModules = (modules: LucidResourceModule[]) =>
	Promise.all(
		modules.map(async (file) => ({
			path: file.path,
			module: await file.load(),
		})),
	);

export default loadResourceModules;
