import { AsyncLocalStorage } from "node:async_hooks";

type RemoteTaskServer = {
	configPath: string;
	connected: boolean;
};

const key = Symbol.for("@lucidcms/core:remote-task-server");
const shared = globalThis as typeof globalThis & {
	[key]?: AsyncLocalStorage<RemoteTaskServer>;
};

/** A config loader may import fresh copies of Lucid. Share the storage, keeping each command in its own async scope. */
export const remoteTaskServer = (shared[key] ??= new AsyncLocalStorage());

/** Gets the current host's --remote command while loading its Vite and runtime configs. */
export const getRemoteTaskServer = (configPath: string) => {
	const server = remoteTaskServer.getStore();
	if (server?.configPath !== configPath) return;
	return {
		/** Confirm remote bindings before the command can run. */
		confirm: () => {
			server.connected = true;
		},
	};
};
