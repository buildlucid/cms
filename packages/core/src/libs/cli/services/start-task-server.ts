import http from "node:http";
import path from "node:path";
import { createServer } from "vite";
import constants from "../../../constants/constants.js";
import getConfigPath from "../../config/get-config-path.js";
import createTaskClient, {
	type RuntimeTaskClient,
} from "../../vite/create-task-client.js";
import findHostCli from "../../vite/find-host-cli.js";
import findLucidViteApi from "../../vite/find-lucid-vite-api.js";
import type { LoadedProject } from "../../vite/lucid.js";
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

/**
 * Starts a Vite task server with runtime bindings and isolated cache. Disables watching, HMR
 * sockets and client optimization; restores `NODE_ENV` on close.
 */
const startTaskServer = async (
	options?: TaskServerOptions & { previewProject?: LoadedProject },
): Promise<TaskServer> => {
	const nodeEnv = process.env.NODE_ENV;
	const restoreNodeEnv = () => {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	};

	const previewProject = options?.previewProject;
	const configPath =
		previewProject?.project.configPath ?? getConfigPath(process.cwd());
	const mode = previewProject ? "production" : "development";

	if (!previewProject) cliSpinner.start("Loading project");
	const hostCli = previewProject
		? undefined
		: await findHostCli(path.dirname(configPath));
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
				// oxlint-disable-next-line lucid/comments -- Vite merges plugin include lists, so emptying must come last
				// Tasks run in server environments, so the client's dependencies, such as the admin's, aren't optimized.
				// Plugins' `include` lists merge into one, so it's emptied after them.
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
					cliSpinner.start(findLucidViteApi(resolved.plugins).startMessage);
				},
			},
		],
		mode,
		clearScreen: false,
		cacheDir: path.join(config.cacheDir ?? "node_modules/.vite", "lucid-tasks"),
		// oxlint-disable-next-line lucid/comments -- runtime sends logs over the hot channel, so HMR must stay on
		// HMR stays on without a socket or watcher, so the runtime can send its logs over the hot channel.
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

export default startTaskServer;
