import type { EnvironmentVariables } from "@lucidcms/core/types";
import constants, { ADAPTER_KEY, PACKAGE_INFO } from "./constants.js";
import adaptConfig from "./services/adapt-config.js";
import type {
	CloudflareRuntimeAdapter,
	CloudflareRuntimeOptions,
	CloudflareRuntimeOptionsValue,
} from "./types.js";

/** Creates the Cloudflare runtime for `defineConfig` with options from environment values, using `@lucidcms/cloudflare/vite` to run, build and execute Lucid commands in the Worker. */
export const cloudflare = (
	options?: CloudflareRuntimeOptionsValue,
): CloudflareRuntimeAdapter => {
	let resolvedOptions: CloudflareRuntimeOptions | undefined =
		typeof options === "function" ? undefined : options;

	return {
		key: ADAPTER_KEY,
		package: PACKAGE_INFO,
		vite: "@lucidcms/cloudflare/vite",
		artifactTypes: [
			constants.BINDINGS_ARTIFACT_TYPE,
			constants.DURABLE_OBJECT_ARTIFACT_TYPE,
			constants.WORKER_HANDLER_ARTIFACT_TYPE,
		],
		adaptConfig,
		getOptions: () => resolvedOptions,
		resolveOptions: async (env: EnvironmentVariables) => {
			if (typeof options === "function" && !resolvedOptions) {
				resolvedOptions = await options(env);
			}
		},
	};
};
