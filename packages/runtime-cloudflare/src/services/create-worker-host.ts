import {
	createAdminDocumentExtension,
	createLucidHost,
	handleDevTask,
	handleHostRequest,
} from "@lucidcms/core/runtime";
import type { EnvironmentVariables, LucidBuild } from "@lucidcms/core/types";
import type { CloudflareExecutionContext } from "../types.js";
import adminShellExtension from "./admin-shell-extension.js";
import createHostCache from "./create-host-cache.js";
import durableObjectAgentRunner from "./durable-object-agent-runner.js";
import getRuntimeContext from "./get-runtime-context.js";
import platformContextExtension from "./platform-context-extension.js";
import workersCache from "./workers-cache.js";

/** Shares a project's host across Worker events in this isolate, keeping bindings scoped to each invocation. */
const createWorkerHost = (build: LucidBuild, options?: { cache?: boolean }) => {
	const cache = createHostCache();
	const runtimeContext = getRuntimeContext({
		compiled: build.dev === undefined,
		host: build.host.meta.host,
		pluginModules: build.pluginModules,
		sharedCache: options?.cache ? workersCache : undefined,
	});
	const extensions = [
		platformContextExtension,
		build.admin
			? createAdminDocumentExtension(build.admin.html)
			: adminShellExtension,
	];

	const getHost = (
		env: EnvironmentVariables,
		ctx?: CloudflareExecutionContext,
	) =>
		cache.get(
			() =>
				createLucidHost({
					...build.host,
					env,
					runtimeContext,
					databaseScope: "invocation",
					adapterDefaults: { agentRunner: durableObjectAgentRunner },
					http: { extensions },
				}),
			ctx && ((promise) => ctx.waitUntil(promise)),
		);

	return {
		handle: async (
			request: Request,
			env: EnvironmentVariables,
			ctx?: CloudflareExecutionContext,
		) => {
			const host = await getHost(env, ctx);
			if (build.dev) {
				const task = await handleDevTask({
					request,
					host,
					dev: build.dev,
					env,
				});
				if (task) return task;
			}

			return handleHostRequest(host, { request, executionContext: ctx, env });
		},
		createInvocation: async (
			env: EnvironmentVariables,
			ctx?: CloudflareExecutionContext,
		) => {
			const host = await getHost(env, ctx);
			return host.createInvocation({ env });
		},
		destroy: cache.destroy,
	};
};

export default createWorkerHost;
