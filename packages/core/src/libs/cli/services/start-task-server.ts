import http from "node:http";
import path from "node:path";
import { createServer } from "vite";
import constants from "../../../constants/constants.js";
import { LucidError } from "../../../utils/errors/index.js";
import getConfigPath from "../../config/get-config-path.js";
import createTaskClient, {
	type RuntimeTaskClient,
} from "../../vite/create-task-client.js";
import findHostCli from "../../vite/find-host-cli.js";
import findLucidViteApi from "../../vite/find-lucid-vite-api.js";
import type { LoadedProject } from "../../vite/lucid.js";
import { remoteTaskServer } from "../../vite/remote-task-server.js";
import type { HostCliIntegration } from "../../vite/types.js";
import cliSpinner from "../spinner.js";
import createViteConfig from "./create-vite-config.js";
import createViteLogger from "./create-vite-logger.js";

export type TaskServerOptions = {
	/**
	 * For `--remote`: runs built-in tasks in the deployment where the runtime supports it, and
	 * connects the runtime's bindings to their deployed resources for tasks that run locally, such
	 * as plugin tasks.
	 */
	remote?: boolean;
};

/** A Vite dev server that runs one command's runtime tasks. */
export type TaskServer = {
	run: RuntimeTaskClient;
	close: () => Promise<void>;
};

type StartOptions = TaskServerOptions & { previewProject?: LoadedProject };

const createTaskServer = async (
	configPath: string,
	hostCli: HostCliIntegration | undefined,
	options?: StartOptions,
): Promise<TaskServer> => {
	const nodeEnv = process.env.NODE_ENV;
	const restoreNodeEnv = () => {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	};

	const previewProject = options?.previewProject;
	const mode = previewProject ? "production" : "development";

	const config = hostCli
		? {
				...(await hostCli.viteConfig({ configPath, remote: options?.remote })),
				configFile: false as const,
				customLogger: createViteLogger(),
			}
		: createViteConfig({
				...(previewProject ? { previewProject } : { configPath }),
				mode,
				remote: options?.remote,
				admin: false,
				prepare: false,
			});

	const server = await createServer({
		...config,
		plugins: [
			...(config.plugins ?? []),
			{
				name: constants.dev.taskServerPlugin,
				// oxlint-disable-next-line lucid/comments -- Vite merges plugin include lists, so emptying goes last
				// Plugins' `include` lists merge into one, so it is emptied after them.
				configEnvironment: {
					order: "post",
					handler: (name, environment) => {
						if (name !== "client") return;
						environment.optimizeDeps = {
							...environment.optimizeDeps,
							noDiscovery: true,
							include: [],
						};
					},
				},
				configResolved: (resolved) => {
					const api = findLucidViteApi(resolved.plugins);
					if (
						hostCli &&
						options?.remote &&
						!remoteTaskServer.getStore()?.connected
					) {
						throw new LucidError({
							message: `The "${api.project.adapter.key}" runtime didn't configure --remote for ${hostCli.name}. Check that it supports remote commands and the host uses its Lucid integration.`,
						});
					}
					cliSpinner.start(api.startMessage);
				},
			},
		],
		mode,
		clearScreen: false,
		cacheDir: path.join(config.cacheDir ?? "node_modules/.vite", "lucid-tasks"),
		// oxlint-disable-next-line lucid/comments -- runtime sends logs over the hot channel
		// HMR stays on without a socket or watcher so the runtime can send its logs over the hot channel.
		server: {
			...config.server,
			middlewareMode: true,
			ws: false,
			watch: null,
		},
	});

	const listener = http.createServer(server.middlewares);
	const close = async () => {
		listener.closeAllConnections();
		await new Promise<void>((resolve) => listener.close(() => resolve()));
		await server.close();
		restoreNodeEnv();
	};

	try {
		await new Promise<void>((resolve, reject) => {
			listener.once("error", reject);
			listener.listen(0, "127.0.0.1", resolve);
		});

		const address = listener.address();
		if (!address || typeof address === "string") {
			throw new Error("The task server did not get a local port.");
		}

		return {
			run: createTaskClient({
				origin: `http://127.0.0.1:${address.port}`,
				token: findLucidViteApi(server.config.plugins).token,
			}),
			close,
		};
	} catch (error) {
		await close();
		throw error;
	}
};

/**
 * Starts a Vite task server with runtime bindings and isolated cache. Disables watching, HMR
 * sockets and client optimization; restores `NODE_ENV` on close.
 */
const startTaskServer = async (options?: StartOptions) => {
	const configPath =
		options?.previewProject?.project.configPath ?? getConfigPath(process.cwd());
	if (!options?.previewProject) cliSpinner.start("Loading project");
	const host = options?.previewProject
		? undefined
		: await findHostCli(path.dirname(configPath));
	const start = () => createTaskServer(configPath, host, options);
	if (!host || !options?.remote) return start();

	return remoteTaskServer.run({ configPath, connected: false }, start);
};

export default startTaskServer;
