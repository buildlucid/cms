import type { LucidViteProject } from "@lucidcms/core/vite";
import type { AstroIntegration } from "astro";
import constants from "./constants.js";
import type { LucidLoggerConfig } from "./internal/logger.js";
import type { LucidAstroOptions } from "./types.js";

/** Loads the compiler only when Astro needs a production admin. */
const buildProjectAdmin = async ({
	configPath,
	projectRoot,
	config,
}: LucidViteProject) => {
	const [{ buildAdmin, createAdminClientConfig }, { builtAssets }] =
		await Promise.all([
			import("@lucidcms/core/build"),
			import("@lucidcms/core/runtime"),
		]);
	return buildAdmin({
		configPath,
		projectRoot,
		assetsDir: builtAssets.directory,
		admin: config.admin,
		clientConfig: createAdminClientConfig(config),
	});
};

/**
 * Integrates Lucid routes, types and admin output with Astro. Waits for development migrations and
 * avoids duplicate request logs.
 */
const lucidCms = (options: LucidAstroOptions = {}): AstroIntegration => {
	/** Settles once the dev server's start-up migrations finish, with whether they completed. */
	let ready: Promise<boolean> | undefined;

	return {
		name: constants.integrationName,
		hooks: {
			"astro:config:setup": async ({
				addMiddleware,
				addWatchFile,
				command,
				config,
				injectRoute,
				updateConfig,
			}) => {
				if (command === "preview") return;

				const { findLucidViteApi, lucid } = await import("@lucidcms/core/vite");
				let admin: ReturnType<typeof buildProjectAdmin> | undefined;
				const plugins = await lucid({
					configPath: options.configPath,
					host: constants.hostKey,
					mode: command === "build" ? "production" : "development",
					admin: command === "dev",
					adminDocument: async () => (await getAdmin()).html,
					// Astro's adapter builds its server module as the `ssr` environment's `index` input.
					serverEntry: { environment: "ssr", input: "index" },
					// Astro's Cloudflare adapter runs this Worker unless the project names its own.
					workerEntry: "@astrojs/cloudflare/entrypoints/server",
				});
				const api = findLucidViteApi(plugins);
				ready = api.ready;

				// Prerender, SSR and client builds share the same HTML and hashed files.
				const getAdmin = () => (admin ??= buildProjectAdmin(api.project));

				if (command === "dev") {
					const { default: createResourceWatchPlugin } =
						await import("./integration/watch.js");
					addWatchFile(api.project.configPath);
					plugins.push(createResourceWatchPlugin(api));
				} else if (
					command === "build" &&
					api.project.config.role !== "content"
				) {
					plugins.push({
						name: "lucid:astro-admin",
						apply: "build",
						applyToEnvironment: (environment) => environment.name === "client",
						async generateBundle() {
							const { files } = await getAdmin();
							for (const file of files) {
								this.emitFile({ type: "asset", ...file });
							}
						},
					});
				}

				// Astro disables server minification when assembling its build. Restore it for
				// the deployed Worker unless the project chose a minifier or opted out.
				if (command === "build" && api.project.adapter.key === "cloudflare") {
					const minify =
						config.vite.environments?.ssr?.build?.minify ??
						config.vite.build?.minify ??
						true;
					plugins.push({
						name: "lucid:astro-worker",
						configEnvironment: (name) =>
							name === "ssr" ? { build: { minify } } : undefined,
					});
				}

				addMiddleware({
					entrypoint: constants.middlewareEntrypoint,
					order: "pre",
				});

				const mountPaths = [
					...constants.mountPaths,
					// Lucid's Vite plugin runs development tasks, such as migrations, through Astro's server.
					...(command === "dev" ? [constants.taskPath] : []),
				];

				for (const mountPath of mountPaths) {
					injectRoute({
						pattern: mountPath,
						entrypoint: constants.routeEntrypoint,
					});
					injectRoute({
						pattern: `${mountPath}/[...path]`,
						entrypoint: constants.routeEntrypoint,
					});
				}

				// Its modules import `lucid:hosted`, which only the project's Vite app can serve.
				const serverEnvironment = {
					optimizeDeps: { exclude: [constants.integrationName] },
				};

				updateConfig({
					// Avoid duplicate Lucid request logs, preserving custom project loggers.
					...(command === "dev" &&
						!config.logger && {
							logger: {
								entrypoint: constants.loggerEntrypoint,
								config: { paths: mountPaths } satisfies LucidLoggerConfig,
							},
						}),
					vite: {
						environments: {
							ssr: serverEnvironment,
							// Builds prerender pages in their own environment, which may bundle Lucid too.
							...(command === "build" && { prerender: serverEnvironment }),
						},
						// Its modules import `lucid:hosted`, so Vite must bundle them rather than leave them to Node.
						ssr: { noExternal: [constants.integrationName] },
						plugins,
					},
				});
			},
			// Astro prints that its server is ready after this hook, so migrations run first, with any prompts they need.
			"astro:server:start": async ({ logger }) => {
				if (ready && !(await ready)) {
					logger.warn(
						"Lucid answers requests with an error until its migrations complete. Fix the problem above, then save a file to retry.",
					);
				}
			},
		},
	};
};

export default lucidCms;
