import type { LucidViteProject } from "@lucidcms/core/vite";
import type { AstroIntegration } from "astro";
import constants from "./constants.js";
import type { LucidLoggerConfig } from "./internal/logger.js";
import type { LucidAstroOptions } from "./types.js";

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
				const autoInvalidate = options.cache?.autoInvalidate;
				const plugins = await lucid({
					configPath: options.configPath,
					host: constants.hostKey,
					hostPageCache: autoInvalidate,
					mode: command === "build" ? "production" : "development",
					admin: command === "dev",
					adminDocument: async () => (await getAdmin()).html,
					// oxlint-disable-next-line lucid/comments -- the input name comes from Astro's adapter
					// Astro's adapter builds its server module as the `ssr` environment's `index` input.
					serverEntry: { environment: "ssr", input: "index" },
					workerEntry: "@astrojs/cloudflare/entrypoints/server",
				});
				const api = findLucidViteApi(plugins);
				if (
					autoInvalidate &&
					(api.project.adapter.key !== "cloudflare" ||
						config.cache?.provider?.entrypoint !==
							"@astrojs/cloudflare/cache/provider")
				) {
					const { LucidError } = await import("@lucidcms/core/runtime");
					throw new LucidError({
						message:
							"Lucid's cache.autoInvalidate needs the Cloudflare runtime and cache: { provider: cacheCloudflare() } in astro.config. Import cacheCloudflare from @astrojs/cloudflare/cache.",
					});
				}
				ready = api.ready;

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

				// oxlint-disable-next-line lucid/comments -- Astro disables server minification when building
				// Astro disables server minification in its build; restore it for the Worker unless the project opted out.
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

				const serverEnvironment = {
					optimizeDeps: { exclude: [constants.integrationName] },
				};

				updateConfig({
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
							...(command === "build" && { prerender: serverEnvironment }),
						},
						// oxlint-disable-next-line lucid/comments -- Vite must bundle modules importing lucid:hosted
						// Its modules import `lucid:hosted`, so Vite must bundle them instead of leaving them to Node.
						ssr: { noExternal: [constants.integrationName] },
						plugins,
					},
				});
			},
			// oxlint-disable-next-line lucid/comments -- Astro prints ready after this hook
			// Astro prints that the server is ready after this hook, so migrations and their prompts run first.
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
