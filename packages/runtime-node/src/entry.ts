import { serve } from "@hono/node-server";
import {
	createLucidHost,
	createSetupLink,
	handleHostRequest,
	logger,
} from "@lucidcms/core/runtime";
import type { LucidBuild } from "@lucidcms/core/types";
import constants from "./constants.js";
import createNodeJobScheduler from "./services/create-node-job-scheduler.js";
import getRuntimeContext from "./services/runtime-context.js";
import type { NodeRuntimeAdapter } from "./types.js";

/**
 * Starts the built server and, for primary deployments, the scheduler. Stops both on process
 * signals.
 */
export const startServer = async (build: LucidBuild) => {
	let destroyRuntime = async () => {};

	try {
		const { runtime } = build.host.definition;

		// Resolved once so the host and the server options share an instance. Node entries only run node() builds.
		const adapter = (await (typeof runtime === "function"
			? runtime()
			: runtime)) as NodeRuntimeAdapter;
		const host = await createLucidHost({
			...build.host,
			definition: { ...build.host.definition, runtime: adapter },
			runtimeContext: getRuntimeContext({
				compiled: true,
				pluginModules: build.pluginModules,
			}),
			databaseScope: "runtime",
		});
		const env = host.env;

		let jobScheduler: ReturnType<typeof createNodeJobScheduler> | undefined;
		let destroyPromise: Promise<void> | undefined;
		destroyRuntime = () => {
			destroyPromise ??= (async () => {
				await jobScheduler?.destroy();
				await host.destroy();
			})();
			return destroyPromise;
		};

		const options = adapter.getOptions();
		const port =
			options?.server?.port ??
			(process.env.PORT
				? Number.parseInt(process.env.PORT, 10)
				: constants.DEFAULT_PORT);
		const hostname =
			options?.server?.hostname ?? process.env.HOST ?? process.env.HOSTNAME;

		const server = serve({
			fetch: (request, requestBindings) =>
				handleHostRequest(host, { request, requestBindings, env }),
			port,
			hostname,
		});

		// Content deployments leave jobs to the primary deployment.
		if (host.config.role !== "content") {
			jobScheduler = createNodeJobScheduler({
				createInvocation: () => host.createInvocation({ env }),
				request: {
					url: host.config.url,
				},
			});
			jobScheduler.start();
		}

		/** Prints a setup link to the console only while no account exists, keeping one that hasn't expired. */
		const printSetupLink = async () => {
			// Content deployments don't serve the admin, so their link would lead nowhere.
			if (host.config.role === "content") return;

			try {
				const setup = await createSetupLink(host, { env });
				if (setup.status === "created") {
					console.log(
						`No account exists yet. Create the first one with this link, which expires in ${setup.expiresInHours} hours:\n${setup.link}`,
					);
				} else if (setup.status === "kept") {
					console.log(
						"No account exists yet. A setup link was already created. For a new one, run `lucidcms users:setup-link`.",
					);
				}
			} catch (error) {
				logger.warn({
					error,
					event: "runtime-node.setup-link.failed",
					message: "Couldn't create a setup link",
					scope: "runtime-node",
				});
			}
		};

		server.on("listening", () => {
			const address = server.address();
			if (!address || typeof address === "string") {
				console.log(address);
			} else {
				console.log(
					address.address === "::"
						? `http://localhost:${address.port}`
						: `http://${address.address}:${address.port}`,
				);
			}

			void printSetupLink();
		});
		server.on("close", () => {
			void destroyRuntime();
		});

		let shutdownPromise: Promise<void> | undefined;
		const shutdown = () => {
			shutdownPromise ??= (async () => {
				let exitCode = 0;

				if (server.listening) {
					await new Promise<void>((resolve) => {
						server.close((error) => {
							if (error) {
								console.error(error);
								exitCode = 1;
							}

							resolve();
						});
					});
				}

				await destroyRuntime();
				process.exit(exitCode);
			})();
			return shutdownPromise;
		};

		process.on("SIGINT", shutdown);
		process.on("SIGTERM", shutdown);
	} catch (error) {
		logger.error({
			error,
			event: "runtime-node.startup.failed",
			message: "Failed to start the Node runtime",
			scope: "runtime-node",
		});
		await logger.flush();
		await destroyRuntime();
		process.exit(1);
	}
};
