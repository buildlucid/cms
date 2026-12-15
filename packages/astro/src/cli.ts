import path from "node:path";
import type { HostCliIntegration } from "@lucidcms/core/vite";

/** Provides Astro commands and task-server Vite config to Lucid's CLI through the package's `lucid.host` entry. */
const astroCli: HostCliIntegration = {
	name: "Astro",
	commands: {
		dev: "astro dev",
		build: "astro build",
		preview: "astro preview",
	},
	viteConfig: async ({ configPath, remote }) => {
		if (remote) {
			const { LucidError } = await import("@lucidcms/core/runtime");
			throw new LucidError({
				message:
					"`--remote` isn't supported in Astro projects, where Astro's adapter connects the runtime's bindings. Configure remote bindings through it instead.",
			});
		}
		// Astro's config, with its integrations, so tasks share `astro dev`'s adapter, bindings and local state.
		const { getViteConfig } = await import("astro/config");
		return getViteConfig(
			{},
			{ root: path.dirname(configPath), logLevel: "warn" },
		)({ command: "serve", mode: "development" });
	},
};

export default astroCli;
