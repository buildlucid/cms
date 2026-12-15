import type { EnvironmentVariables } from "@lucidcms/core/types";
import { ADAPTER_KEY, PACKAGE_INFO } from "./constants.js";
import adaptConfig from "./services/adapt-config.js";
import type {
	NodeRuntimeAdapter,
	NodeRuntimeOptions,
	NodeRuntimeOptionsValue,
} from "./types.js";

/** Creates the Node runtime for `defineConfig` with options from environment values, using `@lucidcms/node/vite` to run and build it. */
export const node = (options?: NodeRuntimeOptionsValue): NodeRuntimeAdapter => {
	let resolvedOptions: NodeRuntimeOptions | undefined =
		typeof options === "function" ? undefined : options;

	return {
		key: ADAPTER_KEY,
		package: PACKAGE_INFO,
		vite: "@lucidcms/node/vite",
		adaptConfig,
		getEnvVars: async ({ logger }) => {
			const { default: getEnvVars } =
				await import("./services/get-env-vars.js");
			return getEnvVars({ logger });
		},
		getOptions: () => resolvedOptions,
		resolveOptions: async (env: EnvironmentVariables) => {
			if (typeof options === "function" && !resolvedOptions) {
				resolvedOptions = await options(env);
			}
		},
	};
};

export { default as createNodeJobScheduler } from "./services/create-node-job-scheduler.js";
