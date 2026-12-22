import type { Plugin } from "vite";

/** Answers Vite's early requests for a Worker's module files, such as `.wasm`, which otherwise log errors in development. Cloudflare's plugin gives the Worker the real files. */
const workerModulesPlugin = (): Plugin => ({
	name: "lucid:cloudflare-worker-modules",
	apply: "serve",
	applyToEnvironment: (environment) => environment.name === "ssr",
	load: {
		filter: { id: /^__CLOUDFLARE_MODULE__/ },
		handler: () => "",
	},
});

export default workerModulesPlugin;
