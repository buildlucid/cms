import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { buildModuleId, hostedModuleId } from "@lucidcms/core/build";
import { LucidError } from "@lucidcms/core/runtime";
import { isTaskServer, type RuntimeViteIntegration } from "@lucidcms/core/vite";
import { normalizePath } from "vite";
import constants, {
	AGENT_RUN_EXPORT,
	DEFAULT_COMPATIBILITY_DATE,
	SCHEDULER_EXPORT,
	SCHEDULER_SERVICE_EXPORT,
	TASK_SERVICE_EXPORT,
} from "./constants.js";
import assetHeadersPlugin from "./services/asset-headers-plugin.js";
import createWorkerConfig from "./services/create-worker-config.js";
import getWorkerSecrets from "./services/get-worker-secrets.js";
import inspectorPortLogsPlugin from "./services/inspector-port-logs-plugin.js";
import listOptimizeEntries from "./services/list-optimize-entries.js";
import loadDevEnv from "./services/load-dev-env.js";
import mergeWorkerConfig from "./services/merge-worker-config.js";
import resolveWorkerArtifacts from "./services/resolve-worker-artifacts.js";
import type { CloudflareRuntimeAdapter } from "./types.js";

const rolldownOptions = {
	output: {
		codeSplitting: {
			groups: [
				// Keep Zod's cyclic dependencies together.
				{ name: "zod", test: /[/\\]node_modules[/\\]zod[/\\]/ },
				// Group the runtime's static imports without pulling in on-demand services or project code.
				{
					name: "lucid",
					test: normalizePath(
						fileURLToPath(import.meta.resolve("@lucidcms/core/runtime")),
					),
				},
			],
		},
	},
};

const workerEntryId = "virtual:lucid/cloudflare-worker";
const hostedWorkerPattern = new RegExp(
	`^${RegExp.escape(constants.HOSTED_WORKER_ENTRY)}(\\?|$)`,
);
const resolvedHostedWorkerPattern = new RegExp(
	`^\\0${RegExp.escape(constants.HOSTED_WORKER_ENTRY)}(\\?|$)`,
);

/** Runs Lucid's Worker with local bindings in Vite's workerd server environment and builds for `cf deploy`, supplying Worker settings so `cloudflare.config.ts` is needed only for unmanaged options. */
const cloudflareVite: RuntimeViteIntegration<CloudflareRuntimeAdapter> = {
	loadEnv: ({ projectRoot, mode }) => loadDevEnv(projectRoot, mode),
	startMessage: "Starting the Worker",
	listen: (adapter) => adapter.getOptions()?.server,
	// Local Explorer is limited to localhost and can be disabled with `X_LOCAL_EXPLORER`.
	devLinks: (url) => {
		const { hostname } = new URL(url);
		const local =
			constants.LOCALHOST_HOSTNAMES.has(hostname) ||
			hostname.endsWith(".localhost");
		if (!local || process.env.X_LOCAL_EXPLORER?.toLowerCase() === "false") {
			return [];
		}

		return [
			{
				label: "🧭 Local Explorer",
				href: `${url}${constants.LOCAL_EXPLORER_PATH}`,
			},
		];
	},
	// Read the tunnel hostname the plugin adds to Vite's allowlist.
	tunnelUrl: (server) => {
		const { allowedHosts } = server.config.server;
		if (allowedHosts === true) return undefined;
		const hostname = allowedHosts.find((host) =>
			host.endsWith(`.${constants.QUICK_TUNNEL_DOMAIN}`),
		);
		return hostname && `https://${hostname}`;
	},
	plugins: (project, { remote, preview, tunnel }) => {
		const { options, handlers } = resolveWorkerArtifacts(
			project.artifacts,
			project.adapter.getOptions(),
			project.config.role,
		);
		// Content Workers leave jobs to the primary Worker, and `--remote` to the deployed one, so
		// they get no job scheduler object.
		const schedulerExport =
			project.config.role === "content" || remote
				? ""
				: `export const ${SCHEDULER_EXPORT} = scheduler;\n`;
		// Content Workers leave tasks and jobs to the primary Worker, so they get no task or scheduler service.
		const serviceExports =
			project.config.role === "content"
				? ""
				: `export const ${TASK_SERVICE_EXPORT} = taskService;
export { ${SCHEDULER_SERVICE_EXPORT} } from "@lucidcms/cloudflare/entry";\n`;
		// A project's own `cloudflare.config.ts` names its Worker and sets the compatibility date.
		const ownsWorker = existsSync(
			path.join(project.projectRoot, constants.CONFIG_FILE),
		);
		// Set by this plugin's `config` hook, which runs before the Cloudflare plugin asks for the Worker's settings. Builds
		// for `lucidcms preview` are only previewed locally, and `--remote` binds a command's task server to the deployed
		// Worker's task service.
		let deploy = false;
		let taskServer = false;
		// Read once `deploy` is known. Only deployed Workers run Workers Cache, so only they mark and purge responses.
		const entrySource = () => {
			const workerOptions = JSON.stringify({
				cache: deploy && options?.cache === true,
			});
			return `import build from "${buildModuleId}";
import { createWorker } from "@lucidcms/cloudflare/entry";
${handlers.imports}

const { worker, agentRun, scheduler, taskService } = createWorker(build, ${handlers.handlers}, ${workerOptions});
export default worker;
export const ${AGENT_RUN_EXPORT} = agentRun;
${schedulerExport}${serviceExports}`;
		};

		return [
			{
				name: "lucid:runtime-cloudflare",
				config: (config, env) => {
					deploy = env.command === "build" && !preview;
					taskServer = isTaskServer(config.plugins);
					return {
						environments: {
							ssr: {
								// Start transforming imports before the Worker requests each module over its Vite connection.
								dev: { preTransformRequests: true },
								build: {
									// Vite leaves server builds unminified, but the Worker's size counts towards Cloudflare's upload limit.
									minify: true,
									rolldownOptions,
								},
								optimizeDeps: {
									entries: listOptimizeEntries(project, [
										"@lucidcms/cloudflare/entry",
										...handlers.modules,
									]),
								},
							},
						},
					};
				},
				applyToEnvironment: (environment) => environment.name === "ssr",
				resolveId: {
					filter: { id: /^virtual:lucid\/cloudflare-worker$/ },
					handler: (source) => `\0${source}`,
				},
				load: {
					filter: { id: /^\0virtual:lucid\/cloudflare-worker$/ },
					handler: () => entrySource(),
				},
			},
			assetHeadersPlugin(),
			inspectorPortLogsPlugin(),
			cloudflare({
				viteEnvironment: { name: "ssr" },
				persistState: options.persistState,
				inspectorPort: options.inspectorPort,
				tunnel,
				// Receives `cloudflare.config.ts`, or the plugin's defaults, and returns it with Lucid's settings added.
				config: (loaded) => ({
					...loaded,
					worker: mergeWorkerConfig(
						loaded.worker,
						createWorkerConfig({
							// Without its own config, the plugin names the Worker from the package or folder, or the name
							// Workers Builds sets.
							name: ownsWorker
								? loaded.worker.name
								: (options?.worker?.name ?? loaded.worker.name),
							compatibilityDate: ownsWorker
								? loaded.worker.compatibilityDate
								: (options?.worker?.compatibilityDate ??
									DEFAULT_COMPATIBILITY_DATE),
							entrypoint: workerEntryId,
							role: project.config.role,
							options,
							secrets: getWorkerSecrets(project, { deploy }),
							worker: loaded.worker,
							deploy,
							remote,
							taskServer,
						}),
					),
				}),
			}),
		];
	},
	hosted: {
		module: "@lucidcms/cloudflare/hosted",
		/** Serves `withLucid`'s Worker entry, which wraps the host's Worker with Lucid's plugin handlers and exports Lucid's Durable Objects and private task and scheduler entries, and caches built assets through `_headers`. */
		plugins: (project, { workerEntry }) => {
			if (!existsSync(path.join(project.projectRoot, constants.CONFIG_FILE))) {
				throw new LucidError({
					message: `The host's Cloudflare adapter reads the Worker from \`${constants.CONFIG_FILE}\`. Add one that wraps its Worker in \`withLucid\` from @lucidcms/cloudflare/config.`,
				});
			}

			const { handlers } = resolveWorkerArtifacts(
				project.artifacts,
				project.adapter.getOptions(),
				project.config.role,
			);
			const serverEnvironment = {
				optimizeDeps: {
					entries: listOptimizeEntries(project, [
						"@lucidcms/cloudflare/entry",
						"@lucidcms/cloudflare/hosted",
						...handlers.modules,
					]),
					// Late optimization restarts the Worker while its initial modules are loading.
					include: ["kysely/migration"],
				},
				build: { rolldownOptions },
			};

			return [
				{
					name: "lucid:runtime-cloudflare-hosted",
					config: () => ({
						resolve: {
							alias: { "cross-fetch": "cross-fetch/dist/browser-ponyfill.js" },
						},
					}),
					configEnvironment: (name) =>
						name === "client" ? undefined : serverEnvironment,
					resolveId: {
						filter: { id: hostedWorkerPattern },
						handler: (source) => `\0${source}`,
					},
					load: {
						filter: { id: resolvedHostedWorkerPattern },
						handler: (id) => {
							// A custom Worker named in `withLucid`'s `entrypoint`, or else the host's own.
							const params = new URLSearchParams(id.split("?")[1]);
							const entry = params.get("entry") ?? workerEntry;
							if (!entry) {
								throw new LucidError({
									message:
										"The host doesn't name its Worker for Lucid to wrap. Name it in `withLucid`'s `entrypoint`.",
								});
							}

							// Content Workers leave jobs and tasks to the primary Worker, so they get no job scheduler object
							// or scheduler and task services.
							const primaryExports =
								project.config.role === "content"
									? ""
									: `export const ${SCHEDULER_EXPORT} = createHostedScheduler(lucid);
export const ${TASK_SERVICE_EXPORT} = createHostedTaskService(lucid);
export { ${SCHEDULER_SERVICE_EXPORT} } from "@lucidcms/cloudflare/entry";\n`;
							return `import lucid from "${hostedModuleId}";
import hostWorker from ${JSON.stringify(entry)};
import { createHostedAgentRun, createHostedScheduler, createHostedTaskService, createHostedWorker } from "@lucidcms/cloudflare/entry";
${handlers.imports}

export default createHostedWorker(lucid, hostWorker, ${handlers.handlers});
export const ${AGENT_RUN_EXPORT} = createHostedAgentRun(lucid);
${primaryExports}`;
						},
					},
				},
				assetHeadersPlugin(),
				inspectorPortLogsPlugin(),
			];
		},
	},
};

export default cloudflareVite;
