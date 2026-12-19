import { randomUUID } from "node:crypto";
import { convertPathToPattern } from "tinyglobby";
import { normalizePath, type Plugin, type PluginOption } from "vite";
import { LucidError } from "../../utils/errors/index.js";
import createAdminClientConfig from "../admin/create-client-config.js";
import loadPluginClis from "../plugins/load-plugin-clis.js";
import assertNoHost from "./assert-no-host.js";
import emptyClientEntryPlugin from "./empty-client-entry-plugin.js";
import loadPluginVite from "./load-plugin-vite.js";
import loadProject from "./load-project.js";
import lucidBuildPlugin from "./lucid-build-plugin.js";
import lucidConfigPlugin from "./lucid-config-plugin.js";
import lucidDevPlugin from "./lucid-dev-plugin.js";
import lucidHostedPlugin from "./lucid-hosted-plugin.js";
import lucidPreparePlugin from "./lucid-prepare-plugin.js";
import publicAssetsPlugin from "./public-assets-plugin.js";
import type { LucidViteOptions, LucidViteProject } from "./types.js";

const createClientPlugins = async (
	project: LucidViteProject,
	serverReady: Promise<boolean>,
	options?: LucidViteOptions,
) => {
	const host = options?.host;
	const content = project.config.role === "content";
	if (options?.admin === false && !(host && content)) return { plugins: [] };

	const { adminEntry, adminPreviewPlugin, createAdminVite } =
		await import("@lucidcms/admin/build");
	if (content) {
		return {
			plugins: [
				...(host ? [] : [emptyClientEntryPlugin()]),
				adminPreviewPlugin(),
			],
		};
	}

	const admin = createAdminVite({
		configPath: project.configPath,
		admin: project.config.admin,
		clientConfig: createAdminClientConfig(project.config),
		serverReady: host ? undefined : serverReady,
	});
	if (!host) return admin;

	return {
		renderDevDocument: admin.renderDevDocument,
		plugins: [
			...admin.plugins
				.filter((plugin) => plugin.apply !== "build")
				.map((plugin): Plugin => ({ ...plugin, apply: "serve" })),
			{
				name: "lucid:admin-scan",
				apply: "serve",
				// oxlint-disable-next-line lucid/comments -- Vite scan entries otherwise reload page as admin deps are found
				// Hosts such as Astro name their own source as the client's scan entries, so the admin's dependencies would
				// otherwise be found as it first loads, each reloading the page. Entries replace Vite's scan of the build's
				// inputs, so they're only added beside a host's own, and as a glob pattern, as Vite reads them.
				configEnvironment: {
					order: "post",
					handler: (name, config) => {
						if (name !== "client" || !config.optimizeDeps?.entries) return;
						return {
							// oxlint-disable-next-line lucid/comments -- Windows path conversion keeps a backslash before @ in scoped packages
							// Forward slashes first, as the Windows conversion keeps a backslash before `@`, as in a scoped package.
							optimizeDeps: {
								entries: [convertPathToPattern(normalizePath(adminEntry))],
							},
						};
					},
				},
			},
		] satisfies Plugin[],
	};
};

/**
 * Loads config, generates types, builds admin assets, adds plugin Vite integrations and runs runtime migrations, with `lucidcms` owning standalone Vite config and framework `host` integrations such as Astro owning their servers.
 *
 * @example
 * ```ts
 * updateConfig({
 *   vite: { plugins: [lucid({ host: "astro" })] },
 * });
 * ```
 */
const lucid = async (options?: LucidViteOptions): Promise<PluginOption[]> => {
	const loaded = await loadProject(options?.configPath, options?.mode);
	if (!options?.host) await assertNoHost(loaded.project.projectRoot);
	return createLucidPlugins(loaded, options);
};

export type LoadedProject = Awaited<ReturnType<typeof loadProject>>;

/** Each Vite app gets fresh plugins, startup state and a task token even when it reuses a loaded project. */
export const createLucidPlugins = async (
	{ project, integration }: LoadedProject,
	options?: LucidViteOptions,
): Promise<PluginOption[]> => {
	const clis = await loadPluginClis(project.config, project.projectRoot);
	const pluginVite = await loadPluginVite({ project, clis });

	const token = randomUUID();

	const host = options?.host;
	if (host && !integration.hosted) {
		throw new LucidError({
			message: `The "${project.adapter.key}" runtime can't run inside the "${host}" host.`,
		});
	}
	if (options?.tunnel && !integration.tunnelUrl) {
		throw new LucidError({
			message: `The "${project.adapter.key}" runtime can't share the dev server through a tunnel.`,
		});
	}
	const props = { project, token, host };
	const deployedDatabase =
		options?.remote === true &&
		project.config.db.config.remoteConnection === "deployed";

	const ready = Promise.withResolvers<boolean>();
	const admin = await createClientPlugins(project, ready.promise, options);

	return [
		lucidConfigPlugin({
			...props,
			ready: ready.promise,
			deployedDatabase,
			startMessage: integration.startMessage ?? "Starting the server",
			devLinks: integration.devLinks,
			tunnelUrl: integration.tunnelUrl,
			listen: integration.listen?.(project.adapter),
		}),
		...(options?.prepare === false
			? []
			: [lucidPreparePlugin({ ...props, clis })]),
		lucidDevPlugin({ token, deployedDatabase, onReady: ready.resolve }),
		publicAssetsPlugin(project.resources.files.public),
		lucidBuildPlugin({
			...props,
			pluginModules: pluginVite.flatMap(({ key, module }) =>
				module ? [{ key, module }] : [],
			),
			renderAdminDocument: admin.renderDevDocument,
			adminDocument: options?.adminDocument,
		}),
		...admin.plugins,
		...pluginVite.flatMap(({ plugins }) => plugins ?? []),
		...(host && integration.hosted
			? [
					lucidHostedPlugin({ project, module: integration.hosted.module }),
					integration.hosted.plugins(project, {
						serverEntry: options?.serverEntry,
						workerEntry: options?.workerEntry,
					}),
				]
			: [
					integration.plugins(project, {
						remote: options?.remote,
						preview: options?.preview,
						tunnel: options?.tunnel,
					}),
				]),
	];
};

export default lucid;
