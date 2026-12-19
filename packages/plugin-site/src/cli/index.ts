import path from "node:path";
import type { LucidPluginCliFactory } from "@lucidcms/core/types";
import type { PluginOption } from "vite";
import type { SitePluginOptionsInternal } from "../types.js";
import clearCache from "./clear-cache.js";
import listPublicFiles from "./list-public-files.js";
import buildSite from "./static/build-site.js";
import resolveIntegrations from "./ui/resolve-integrations.js";
import uiVitePlugins from "./ui/ui-vite-plugins.js";
import loadSiteViteConfig from "./vite/load-site-vite-config.js";
import { SITE_MODULE_ID } from "./vite/site-module-plugin.js";
import siteVitePlugins from "./vite/site-vite-plugins.js";
import writeKilnManifest from "./write-kiln-manifest.js";

const siteCli: LucidPluginCliFactory<SitePluginOptionsInternal> = (options) => {
	const ui = options.ui?.length ? resolveIntegrations(options.ui) : null;
	const root = (projectRoot: string) =>
		path.resolve(projectRoot, options.directory);

	return {
		hooks: {
			prepare: (props) =>
				writeKilnManifest({
					root: root(props.projectRoot),
					config: props.config,
					options,
					ui,
				}),
			vite: async (props) => {
				const siteRoot = root(props.projectRoot);
				const plugins: PluginOption[] = siteVitePlugins({
					root: siteRoot,
					ui,
					runtime: props.runtime,
					publicFiles: listPublicFiles(props.publicFiles, props.projectRoot),
				});
				if (ui) {
					plugins.push(
						...(await uiVitePlugins({
							root: siteRoot,
							projectRoot: props.projectRoot,
							integrations: ui,
						})),
					);
				}
				const vite =
					props.configEnv &&
					(await loadSiteViteConfig(siteRoot, props.configEnv));
				if (vite) plugins.push(...vite.plugins);
				return {
					plugins,
					configDependencies: vite?.configDependencies,
					module: SITE_MODULE_ID,
				};
			},
		},
		commands: [
			{
				key: "site:build",
				description: "Build a static site into its own output folder",
				run: (props) => buildSite(options, props),
			},
			{
				key: "site:clear-cache",
				description:
					"Clear stored ISR pages and fragments, so they render afresh on their next request",
				run: (props) => clearCache(options, props),
			},
		],
	};
};

export default siteCli;
