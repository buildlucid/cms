import { isIPv6 } from "node:net";
import type { Plugin, ViteDevServer } from "vite";
import constants from "../../constants/constants.js";
import cliLogger from "../cli/logger.js";
import { startLoggerBuffering, stopLoggerBuffering } from "../logger/index.js";
import checkDeployedMigrations from "./check-deployed-migrations.js";
import createTaskClient from "./create-task-client.js";
import runMigrateTask from "./run-migrate-task.js";
import type { LucidPluginProps, LucidViteApi } from "./types.js";
import writeRuntimeLog from "./write-runtime-log.js";

/** A host can reuse the same plugins when Vite replaces the server and runs migrations again. */
export const serverReadiness = new WeakMap<ViteDevServer, Promise<boolean>>();

/** Builds the dev server's origin from its listening address, for requests the plugin sends to itself. */
const getOrigin = (server: ViteDevServer) => {
	const address = server.httpServer?.address();
	if (!address || typeof address === "string") return undefined;

	const protocol = server.config.server.https ? "https" : "http";

	// A wildcard address answers on loopback too, while a specific interface only answers on its own address.
	const host =
		address.address === "0.0.0.0" || address.address === "::"
			? "localhost"
			: address.address;
	return `${protocol}://${isIPv6(host) ? `[${host}]` : host}:${address.port}`;
};

/**
 * Waits for startup restarts, then migrates before serving requests and reports `onReady`.
 * Flushes logs after startup output. Closing the server cancels migrations and prompts.
 * Middleware hosts run their own migrations. A deployed database, under `--remote`, only has its
 * migrations checked, and the server serves whatever the check finds.
 */
const lucidDevPlugin = (
	props: Pick<LucidPluginProps, "token"> &
		Pick<LucidViteApi, "deployedDatabase"> & {
			onReady: (ready: boolean) => void;
		},
): Plugin => {
	const active = new Set<AbortSignal>();
	let cancelBeforeListen: (() => void) | undefined;

	return {
		name: "lucid:dev",
		apply: "serve",
		closeServer({ reason }) {
			// A failed setup never listens or emits HTTP close. A restart closes the previous server first.
			if (reason === "close") cancelBeforeListen?.();
		},
		configureServer(server) {
			for (const environment of Object.values(server.environments)) {
				if (environment.config.consumer !== "server") continue;
				environment.hot.on(constants.dev.logEvent, writeRuntimeLog);
			}
			const httpServer = server.httpServer;
			if (!httpServer) {
				props.onReady(true);
				return;
			}

			// Keep cancellation per server because Vite configures the replacement before closing its predecessor.
			const startup = new AbortController();
			const { promise: ready, resolve } = Promise.withResolvers<boolean>();

			serverReadiness.set(server, ready);
			const cancel = () => {
				if (cancelBeforeListen === cancel) cancelBeforeListen = undefined;
				active.delete(startup.signal);
				startup.abort();
				resolve(false);
			};
			cancelBeforeListen = cancel;
			httpServer.once("close", cancel);
			void ready.then((result) => {
				// Either the old server or a failed replacement can close first.
				if (startup.signal.aborted && active.size > 0) return;
				props.onReady(result);
				// Flush after the startup banner, leaving the buffer to a replacement if this server closes.
				setTimeout(() => {
					if (!startup.signal.aborted) void stopLoggerBuffering();
				});
			});

			server.middlewares.use(async (request, response, next) => {
				if (
					request.method === "POST" &&
					request.url?.startsWith(constants.tasks.path) &&
					request.headers[constants.dev.taskTokenHeader] === props.token
				) {
					return next();
				}
				if (await ready) return next();

				response.statusCode = 503;
				response.setHeader("Content-Type", "text/plain; charset=utf-8");
				response.end(
					"Lucid's migrations did not complete. Check the terminal, then save a file to retry.",
				);
			});

			/** Plugins may restart the server during `listen`. */
			let listening: Promise<ViteDevServer | void> | undefined;

			httpServer.once("listening", async () => {
				startLoggerBuffering();
				// Wait for plugin-triggered restarts to complete before migration.
				await listening;
				if (startup.signal.aborted) return;

				const origin = getOrigin(server);
				if (!origin) return resolve(false);
				const { signal } = startup;
				const run = createTaskClient({ origin, token: props.token, signal });
				try {
					if (props.deployedDatabase) {
						await checkDeployedMigrations(run);
						return resolve(true);
					}

					const result = await runMigrateTask(run, { quiet: true }, signal);
					resolve(result.status === "complete");
				} catch (error) {
					if (!signal.aborted) {
						cliLogger.errorInstance(
							error instanceof Error ? error : new Error(String(error)),
							props.deployedDatabase
								? "Couldn't check the deployed database's migrations"
								: "Migrations failed",
						);
					}
					// Requests still reach a deployed database the check couldn't, so they report their own errors.
					resolve(props.deployedDatabase && !signal.aborted);
				}
			});

			// Wrap `listen` after other plugins finish configuring the server.
			return () => {
				active.add(startup.signal);
				const listen = server.listen.bind(server);
				server.listen = (...args) => {
					cancelBeforeListen = undefined;
					const result = listen(...args);
					// Settle startup on listen failure even if no close event fires.
					listening = result.catch(cancel);
					return result;
				};
			};
		},
	};
};

export default lucidDevPlugin;
