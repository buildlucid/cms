import path from "node:path";
import { LucidError } from "@lucidcms/core";
import {
	type ConfigEnv,
	loadConfigFromFile,
	normalizePath,
	type Plugin,
} from "vite";
import { PLUGIN_KEY } from "../../constants.js";
import type { SiteViteConfig } from "../../types.js";
import scopeSitePlugins from "./scope-site-plugins.js";

const supported = {
	plugins: true,
	assetsInclude: true,
	define: true,
	resolve: { alias: true },
	css: { preprocessorOptions: true },
} satisfies Record<keyof SiteViteConfig, true | Record<string, true>>;

/** Loads the site's client plugins and lists config files and imports that should restart development. */
const loadSiteViteConfig = async (root: string, env: ConfigEnv) => {
	const loaded = await loadConfigFromFile(env, undefined, root);
	const dependencies = new Set<string>();
	if (env.command === "serve" && !env.isPreview) {
		for (const extension of ["js", "mjs", "ts", "cjs", "mts", "cts"]) {
			dependencies.add(path.join(root, `vite.config.${extension}`));
		}
		for (const dependency of loaded?.dependencies ?? []) {
			dependencies.add(path.resolve(dependency));
		}
	}

	const configDependencies = [...dependencies];
	if (!loaded) return { plugins: [], configDependencies };

	const unsupported = Object.keys(loaded.config).filter(
		(key) => !Object.hasOwn(supported, key),
	);
	for (const key of ["resolve", "css"] as const) {
		for (const option of Object.keys(loaded.config[key] ?? {})) {
			if (!Object.hasOwn(supported[key], option)) {
				unsupported.push(`${key}.${option}`);
			}
		}
	}
	if (unsupported.length) {
		throw new LucidError({
			scope: PLUGIN_KEY,
			message: `${loaded.path} sets unsupported site Vite options: ${unsupported.join(", ")}. Use plugins, resolve.alias, css.preprocessorOptions, assetsInclude or define.`,
		});
	}

	const { plugins = [], ...settings } = loaded.config;
	const config: Plugin = {
		name: "lucid:site-config",
		enforce: "pre",
		config: () => settings,
	};

	return {
		plugins: [
			config,
			...(await scopeSitePlugins(plugins, `${normalizePath(root)}/`)),
		],
		configDependencies,
	};
};

export default loadSiteViteConfig;
