import type { Plugin, PluginOption } from "vite";

/** Runs site compilers on client files inside the site directory, retaining each plugin's own filters and order. */
const scopeSitePlugins = async (
	options: PluginOption[],
	directory: string,
): Promise<Plugin[]> => {
	const plugins: Plugin[] = [];
	for (const option of options) {
		const plugin = await option;
		if (!plugin) continue;
		if (Array.isArray(plugin)) {
			plugins.push(...(await scopeSitePlugins(plugin, directory)));
			continue;
		}

		const { applyToEnvironment, configEnvironment, transform }: Plugin = plugin;
		const scoped: Plugin = {
			...plugin,
			applyToEnvironment: (environment) => environment.name === "client",
		};
		if (configEnvironment) {
			const hook =
				typeof configEnvironment === "function"
					? { handler: configEnvironment }
					: configEnvironment;
			scoped.configEnvironment = {
				...hook,
				handler(name, config, env) {
					if (name !== "client") return;
					return hook.handler.call(this, name, config, env);
				},
			};
		}
		if (transform) {
			const hook =
				typeof transform === "function" ? { handler: transform } : transform;
			scoped.transform = {
				...hook,
				handler(code, id, options) {
					if (!id.startsWith(directory)) return;
					return hook.handler.call(this, code, id, options);
				},
			};
		}
		if (applyToEnvironment) {
			scoped.applyToEnvironment = async (environment) => {
				if (environment.name !== "client") return false;
				const applied = await applyToEnvironment.call(plugin, environment);
				if (!applied) return false;
				if (applied !== true) return scopeSitePlugins([applied], directory);

				const {
					config,
					configEnvironment,
					configResolved,
					configureServer,
					...client
				} = scoped;
				return client;
			};
		}
		plugins.push(scoped);
	}
	return plugins;
};

export default scopeSitePlugins;
