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
	viteConfig: async ({ configPath }) => {
		const { getViteConfig } = await import("astro/config");
		return getViteConfig(
			{},
			{ root: path.dirname(configPath), logLevel: "warn" },
		)({ command: "serve", mode: "development" });
	},
};

export default astroCli;
