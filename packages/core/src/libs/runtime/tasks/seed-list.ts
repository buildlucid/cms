import z from "zod";
import collectSeeds from "../../seed/collect-seeds.js";
import defineRuntimeTask from "./define-runtime-task.js";
import loadResourceModules from "./load-resource-modules.js";

/** Lists every project and plugin seed by key, without opening a database connection. */
const seedListTask = defineRuntimeTask({
	input: z.object({}),
	run: async (context) =>
		Object.keys(
			collectSeeds({
				definitions: context.host.config.seeds,
				modules: await loadResourceModules(context.resources.seeds),
			}),
		).sort(),
});

export default seedListTask;
