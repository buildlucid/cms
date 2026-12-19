import { AsyncLocalStorage } from "node:async_hooks";
import type { LucidBuild } from "@lucidcms/core/types";
import { env as workerEnv } from "cloudflare:workers";
import createWorkerHost from "./services/create-worker-host.js";
import type { CloudflareHostedLucid, CloudflarePlatform } from "./types.js";

/** Runs Lucid in a framework's Worker, forwarding the current platform to its host. */
export const createHostedLucid = (
	build: LucidBuild,
	options?: { cache?: boolean; remote?: boolean },
): CloudflareHostedLucid => {
	const cache = !build.dev && options?.cache === true;
	const host = createWorkerHost(build, { cache, remote: options?.remote });
	const platforms = new AsyncLocalStorage<CloudflarePlatform>();

	const resolvePlatform = (platform?: CloudflarePlatform): CloudflarePlatform =>
		platform ?? platforms.getStore() ?? { env: workerEnv };

	return {
		cache,
		handle: (request) => {
			const platform = resolvePlatform();
			platform.forwarded = true;
			return host.handle(request, platform.env, platform.ctx);
		},
		createInvocation: (platform) => {
			const { env, ctx } = resolvePlatform(platform);
			return host.createInvocation(env, ctx);
		},
		handleTask: (request, platform) =>
			host.handleTask(request, platform.env, platform.ctx),
		withPlatform: (platform, run) => platforms.run(platform, run),
		build,
		destroy: host.destroy,
	};
};
