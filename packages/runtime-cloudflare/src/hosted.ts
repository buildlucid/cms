import { AsyncLocalStorage } from "node:async_hooks";
import type { LucidBuild } from "@lucidcms/core/types";
import { env as workerEnv } from "cloudflare:workers";
import createWorkerHost from "./services/create-worker-host.js";
import type { CloudflareHostedLucid, CloudflarePlatform } from "./types.js";

/** Runs Lucid in a framework's Worker, forwarding the current platform to its host. */
export const createHostedLucid = (build: LucidBuild): CloudflareHostedLucid => {
	const host = createWorkerHost(build);
	const platforms = new AsyncLocalStorage<CloudflarePlatform>();

	/** Prerendered pages have bindings without an active request. */
	const resolvePlatform = (platform?: CloudflarePlatform) =>
		platform ?? platforms.getStore() ?? { env: workerEnv };

	return {
		handle: (request) => {
			const { env, ctx } = resolvePlatform();
			return host.handle(request, env, ctx);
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
