import { EventEmitter } from "node:events";
import type { Connect, ViteDevServer } from "vite";
import { beforeEach, expect, test, vi } from "vitest";
import checkDeployedMigrations from "./check-deployed-migrations.js";
import lucidDevPlugin from "./lucid-dev-plugin.js";
import runMigrateTask from "./run-migrate-task.js";

vi.mock("../logger/index.js", () => ({
	startLoggerBuffering: vi.fn(),
	stopLoggerBuffering: vi.fn(async () => {}),
}));
vi.mock("./run-migrate-task.js", () => ({
	default: vi.fn(async () => ({ status: "complete" })),
}));
vi.mock("./check-deployed-migrations.js", () => ({
	default: vi.fn(async () => {}),
}));

beforeEach(() => {
	vi.clearAllMocks();
});

const createServer = () => {
	let middleware: Connect.NextHandleFunction | undefined;
	const httpServer = Object.assign(new EventEmitter(), {
		address: () => ({ address: "127.0.0.1", port: 6543 }),
	});
	const server = {
		config: { server: {} },
		environments: {},
		middlewares: {
			use: (handler: Connect.NextHandleFunction) => {
				middleware = handler;
			},
		},
		httpServer,
		listen: async () => server,
	};
	return {
		server: server as unknown as ViteDevServer,
		httpServer,
		close: () => httpServer.emit("close"),
		request: (input: Partial<Connect.IncomingMessage> = {}) =>
			new Promise<number | "next">((resolve) => {
				const response = {
					statusCode: 200,
					setHeader: () => {},
					end: () => resolve(response.statusCode),
				};
				middleware?.(
					{ headers: {}, ...input } as Connect.IncomingMessage,
					response as never,
					() => resolve("next"),
				);
			}),
	};
};

const createPlugin = (options?: { deployedDatabase?: boolean }) => {
	const onReady = vi.fn();
	const plugin = lucidDevPlugin({
		onReady,
		token: "token",
		deployedDatabase: options?.deployedDatabase ?? false,
	});
	const configureServer = plugin.configureServer;
	if (typeof configureServer !== "function") {
		throw new Error("Missing configureServer");
	}

	return {
		onReady,
		closeBeforeListen: async () => {
			if (typeof plugin.closeServer !== "function") {
				throw new Error("Missing closeServer");
			}
			await plugin.closeServer.call({} as never, { reason: "close" });
		},
		setUp: async (server: ViteDevServer) => {
			const finish = configureServer.call({} as never, server);
			if (typeof finish === "function") finish();
		},
	};
};

test("a server closed for a replacement that reuses the plugin leaves startup to the replacement", async () => {
	const { onReady, setUp } = createPlugin();
	const previous = createServer();
	const replacement = createServer();
	await setUp(previous.server);
	await setUp(replacement.server);
	previous.close();

	expect(await previous.request()).toBe(503);
	const replacementResult = await Promise.race([
		replacement.request(),
		new Promise((resolve) => setTimeout(() => resolve("waiting"), 20)),
	]);
	expect(replacementResult).toBe("waiting");

	expect(onReady).not.toHaveBeenCalled();
	replacement.httpServer.emit("listening");
	await vi.waitFor(() => {
		expect(onReady).toHaveBeenCalledExactlyOnceWith(true);
	});
});

test("a failed replacement leaves readiness to the original server", async () => {
	const { onReady, setUp, closeBeforeListen } = createPlugin();
	const original = createServer();
	const replacement = createServer();
	await setUp(original.server);
	await original.server.listen();
	await setUp(replacement.server);
	await closeBeforeListen();
	expect(await replacement.request()).toBe(503);
	expect(onReady).not.toHaveBeenCalled();
	original.httpServer.emit("listening");
	await vi.waitFor(() => expect(onReady).toHaveBeenCalledExactlyOnceWith(true));
});

test("a server that listens and stays runs its migrations", async () => {
	const { onReady, setUp } = createPlugin();
	const { server, httpServer } = createServer();
	server.listen = async () => {
		await Promise.resolve();
		httpServer.emit("listening");
		return server;
	};
	await setUp(server);

	await server.listen();

	await vi.waitFor(() => {
		expect(onReady).toHaveBeenCalledExactlyOnceWith(true);
	});
	expect(runMigrateTask).toHaveBeenCalledOnce();
});

test("a server replaced while it listens leaves migrations to its replacement", async () => {
	const { onReady, setUp } = createPlugin();
	const { server, httpServer, close } = createServer();
	server.listen = async () => {
		await Promise.resolve();
		httpServer.emit("listening");
		await new Promise((resolve) => setTimeout(resolve));
		close();
		return server;
	};
	await setUp(server);

	await server.listen();
	await new Promise((resolve) => setTimeout(resolve));

	expect(runMigrateTask).not.toHaveBeenCalled();
	expect(onReady).toHaveBeenCalledExactlyOnceWith(false);
});

test("a server that fails to listen ends its startup", async () => {
	const { onReady, setUp } = createPlugin();
	const { server } = createServer();
	server.listen = async () => {
		throw new Error("listen EADDRNOTAVAIL");
	};
	await setUp(server);

	await expect(server.listen()).rejects.toThrow("EADDRNOTAVAIL");

	expect(onReady).toHaveBeenCalledExactlyOnceWith(false);
});

test("only this server's task requests pass the migration gate", async () => {
	const { setUp } = createPlugin();
	const { server, request, close } = createServer();
	await setUp(server);
	const task = {
		url: "/__lucid/tasks/migrate",
		method: "POST",
		headers: { "x-lucid-task-token": "token" },
	};
	const valid = request(task);
	const stale = request({ ...task, headers: { "x-lucid-task-token": "old" } });
	const page = request({ ...task, url: "/admin" });
	const get = request({ ...task, method: "GET" });
	close();

	expect(await valid).toBe("next");
	expect(await stale).toBe(503);
	expect(await page).toBe(503);
	expect(await get).toBe(503);
});

test("closing during migration cancels the task and settles readiness once", async () => {
	const { onReady, setUp } = createPlugin();
	const { server, httpServer, close } = createServer();
	await setUp(server);
	const migration =
		Promise.withResolvers<Awaited<ReturnType<typeof runMigrateTask>>>();
	vi.mocked(runMigrateTask).mockReturnValueOnce(migration.promise);
	httpServer.emit("listening");
	await vi.waitFor(() => expect(runMigrateTask).toHaveBeenCalledOnce());
	const signal = vi.mocked(runMigrateTask).mock.calls[0]?.[2];
	close();
	expect(signal?.aborted).toBe(true);
	migration.resolve({ status: "complete", migrated: false });
	await migration.promise;
	expect(onReady).toHaveBeenCalledExactlyOnceWith(false);
});

test("with --remote on a deployed database, the server only checks migrations and serves", async () => {
	const { onReady, setUp } = createPlugin({ deployedDatabase: true });
	const { server, httpServer, request, close } = createServer();
	await setUp(server);

	httpServer.emit("listening");

	await vi.waitFor(() => expect(onReady).toHaveBeenCalledExactlyOnceWith(true));
	expect(checkDeployedMigrations).toHaveBeenCalledOnce();
	expect(runMigrateTask).not.toHaveBeenCalled();
	expect(await request({ url: "/admin", method: "GET" })).toBe("next");
	close();
});
