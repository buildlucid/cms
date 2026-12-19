import path from "node:path";
import { createServer, type Plugin, type ViteDevServer } from "vite";
import getConfigPath from "../../config/get-config-path.js";
import {
	startLoggerBuffering,
	stopLoggerBuffering,
} from "../../logger/index.js";
import createCommandTelemetryReporter, {
	type CommandTelemetryReporter,
} from "../../telemetry/command-reporter.js";
import createTaskClient from "../../vite/create-task-client.js";
import findLucidViteApi from "../../vite/find-lucid-vite-api.js";
import type { LucidViteApi } from "../../vite/types.js";
import watchProject from "../../vite/watch-project.js";
import cliLogger from "../logger.js";
import createViteConfig from "../services/create-vite-config.js";
import getSetupLink from "../services/get-setup-link.js";
import {
	clearDevScreen,
	getServerUrl,
	logRestart,
	logServerReady,
} from "../services/server-logger.js";
import updateAvailable from "../services/update-available.js";
import cliSpinner from "../spinner.js";

/** The spinner's startup step, as a deployed database, under `--remote`, only has its migrations checked. */
const migrationStep = (api: LucidViteApi) =>
	api.deployedDatabase ? "Checking migrations" : "Running migrations";

const warnMigrationsIncomplete = () => {
	cliLogger.warn(
		"Lucid answers requests with an error until its migrations complete. Fix the problem above, then save a file to retry.",
	);
};

/** Starts Lucid in the runtime's Vite environment, refreshing plugins, config and resources on every restart while keeping the running server if its replacement fails. */
const devCommand = async (options?: {
	watch?: string;
	clearScreen?: boolean;
	remote?: boolean;
	tunnel?: boolean;
}) => {
	const commandStartedAt = Date.now();
	const watchPaths = options?.watch ? [path.resolve(options.watch)] : [];
	let server: ViteDevServer | undefined;
	let telemetryReporter: CommandTelemetryReporter | undefined;
	let changedFile: string | undefined;
	/** File edits wait for the previous restart, including its migrations. */
	let pendingChanges: Promise<void> | undefined;
	/** Vite's in-place server replacement, including restarts requested by plugins. */
	let restarting: Promise<void> | undefined;
	let closing = false;
	/** Startup restarts share the initial banner until the server is ready. */
	let started = false;

	// A save can emit several events, so restarts wait briefly for them to settle, and edits made during a restart lead
	// to one more restart with the latest files.
	const requestRestart = (file: string) => {
		if (closing) return;

		changedFile = file;

		pendingChanges ??= (async () => {
			await new Promise((resolve) => setTimeout(resolve, 100));

			while (changedFile && server && !closing) {
				await server.restart();
			}
		})()
			.catch((error: unknown) => {
				if (error instanceof Error) {
					cliLogger.errorInstance(error, "Failed to restart the server");
				} else {
					cliLogger.error("Failed to restart the server", "Unknown error");
				}
			})
			.finally(() => {
				pendingChanges = undefined;
			});
	};

	const shutdown = async () => {
		if (closing) process.exit(130);
		closing = true;

		// Wait for Vite to swap servers. Closing the new one cancels any pending migration prompt.
		await restarting?.catch(() => undefined);
		cliSpinner.stop();
		await server?.close();
		process.exit(0);
	};

	/** Gives `shutdown` sole control of stop signals to prevent early exits from runtimes such as Miniflare, whose cleanup still runs through server closure and process exit hooks. */
	const ownShutdownSignals = () => {
		for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
			process.removeAllListeners(signal);
			process.on(signal, shutdown);
		}
	};

	/** Set up on every server Vite creates, so restarts it or other plugins start get the same treatment. */
	const cliPlugin: Plugin = {
		name: "lucid:cli-dev",
		// Show the runtime startup message after project loading only for the first server, preserving restart messages.
		configResolved(config) {
			if (!server) {
				cliSpinner.start(findLucidViteApi(config.plugins).startMessage);
			}
		},
		// Leave config edits to restart before framework plugins can reload the page against the old server.
		hotUpdate: {
			order: "pre",
			handler({ file, server }) {
				if (this.environment.config.consumer !== "server") return;
				const { project } = findLucidViteApi(server.config.plugins);
				const absolute = path.resolve(file);
				if (
					absolute === project.configPath ||
					project.configDependencies.includes(absolute)
				) {
					return [];
				}
			},
		},
		configureServer(created) {
			const api = findLucidViteApi(created.config.plugins);
			watchProject(created, {
				project: api.project,
				ready: api.ready,
				inputs: watchPaths,
				onChange: requestRestart,
			});

			const restart = created.restart.bind(created);
			created.restart = async (forceOptimize) => {
				const reason =
					changedFile && `${path.relative(process.cwd(), changedFile)} changed`;
				changedFile = undefined;
				const elapsed = cliLogger.startTimer();
				if (started) {
					if (reason && options?.clearScreen !== false) clearDevScreen();
					cliSpinner.start(
						reason ? `${reason}, restarting` : "Restarting the server",
					);
					startLoggerBuffering();
				}

				try {
					// Refresh Lucid's plugins in Vite's shared config, keeping the original tunnel.
					const { plugins = [] } = createViteConfig({
						configPath: api.project.configPath,
						mode: "development",
						remote: options?.remote,
					});
					// Observe plugin rejections until Vite reads the plugins.
					void Promise.allSettled(
						plugins.filter((plugin) => plugin instanceof Promise),
					);
					created.config.inlineConfig.plugins = [...plugins, cliPlugin];
					restarting = restart(forceOptimize);
					await restarting;
				} catch (error) {
					cliSpinner.stop();
					await stopLoggerBuffering();
					throw error;
				}

				ownShutdownSignals();
				if (!started || closing) return;

				// Vite replaces the running server in place only when the new config loads successfully.
				const next = findLucidViteApi(created.config.plugins);
				if (next === api) {
					cliSpinner.stop();
					cliLogger.info(
						"The last working server is still running. Save a file to retry.",
					);
					await stopLoggerBuffering();
					return;
				}

				cliSpinner.start(migrationStep(next));
				const ready = await next.ready;
				if (closing) return;
				cliSpinner.stop();

				const time = cliLogger.formatMilliseconds(elapsed());
				logRestart(
					reason
						? `${reason}, restarted in ${time}`
						: `Server restarted in ${time}`,
				);

				await stopLoggerBuffering();
				if (!ready) warnMigrationsIncomplete();
			};
		},
	};

	try {
		const elapsed = cliLogger.startTimer();
		const inlineConfig = createViteConfig({
			configPath: getConfigPath(process.cwd()),
			mode: "development",
			remote: options?.remote,
			tunnel: options?.tunnel,
		});
		inlineConfig.plugins = [...(inlineConfig.plugins ?? []), cliPlugin];

		// Runtime logs from starting up follow the banner rather than interrupting it.
		startLoggerBuffering();
		cliSpinner.start("Loading project");
		server = await createServer(inlineConfig);
		ownShutdownSignals();

		const { project } = findLucidViteApi(server.config.plugins);
		const packageUpdates = updateAvailable({
			config: project.config,
			runtimeContext: project.runtimeContext,
		}).catch(() => undefined);
		telemetryReporter = createCommandTelemetryReporter({
			config: project.config,
			env: project.env,
			runtimeContext: project.runtimeContext,
			projectRoot: project.projectRoot,
			command: "dev",
			startedAt: commandStartedAt,
		});

		await server.listen();
		cliSpinner.start(migrationStep(findLucidViteApi(server.config.plugins)));
		// Await the active server's migrations. A replaced server settles `ready` when it closes.
		let api: LucidViteApi;
		let migrated: boolean;
		let awaited: Promise<void> | undefined;
		do {
			awaited = restarting;
			await Promise.allSettled([pendingChanges, awaited]);
			api = findLucidViteApi(server.config.plugins);
			migrated = await api.ready;
		} while (!closing && (pendingChanges || restarting !== awaited));
		if (closing) return;
		if (!server.httpServer?.listening) {
			throw new Error("The server stopped listening while it started.");
		}
		started = true;

		const url = getServerUrl(server.resolvedUrls, server.httpServer.address());
		// Only this first banner creates a setup link, so restarts leave the printed one working. A deployed database
		// gets its link from `lucidcms users:setup-link --remote`, which uses the deployed site's URL.
		const setupLink =
			migrated && !api.deployedDatabase
				? await getSetupLink(
						createTaskClient({ origin: url, token: api.token }),
					)
				: undefined;
		logServerReady({
			url,
			config: api.project.config,
			apiDocs: api.project.config.http.docs.enabled,
			tunnelUrl: options?.tunnel ? api.tunnelUrl?.(server) : undefined,
			links: api.devLinks?.(url),
			heading: "Development server ready",
			elapsed: elapsed(),
			setupLink,
		});

		await stopLoggerBuffering();
		if (!migrated) warnMigrationsIncomplete();

		void telemetryReporter.report({
			outcome: "succeeded",
			stage: "server_listen",
		});
		void packageUpdates.then((update) => update?.renderUpdateBox());
	} catch (error) {
		cliSpinner.stop();
		await server?.close();
		await stopLoggerBuffering();

		if (error instanceof Error) {
			cliLogger.errorInstance(error, "Failed to start the server");
		} else {
			cliLogger.error("Failed to start the server", "Unknown error");
		}

		await telemetryReporter?.report({
			outcome: "failed",
			stage: "runtime_initialization",
		});
		process.exit(1);
	}
};

export default devCommand;
