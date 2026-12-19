import type { CloudflareDurableObjectArtifact } from "@lucidcms/cloudflare/types";
import { createDatabaseAdapterFactory } from "@lucidcms/core/extension";
import { DurableSqliteAdapter } from "../adapter.js";
import { ADAPTER_KEY, DATABASE_EXPORT, DEFAULT_BINDING } from "../constants.js";
import type {
	DurableSqliteAdapterOptions,
	DurableSqliteAdapterOptionsFactory,
} from "../types.js";

/**
 * Declares the namespace at build time and resolves its database for each invocation. An environment callback gives
 * the build its `binding` and `worker` from the build's environment, and each connection its options from that
 * invocation's environment.
 */
const createDurableSqliteAdapter = (
	options:
		| DurableSqliteAdapterOptions
		| DurableSqliteAdapterOptionsFactory = {},
) =>
	createDatabaseAdapterFactory({
		adapter: ADAPTER_KEY,
		resolve: () => new DurableSqliteAdapter(options),
		hooks: {
			runtime: async (env) => {
				const { binding = DEFAULT_BINDING, worker } =
					typeof options === "function" ? await options(env) : options;
				const artifact: CloudflareDurableObjectArtifact = {
					type: "cloudflare:durable-object",
					custom: {
						binding,
						exportName: DATABASE_EXPORT,
						service: "LucidSqliteService",
						...(worker
							? { worker }
							: { module: "@lucidcms/durable-sqlite/worker" }),
					},
				};
				return [artifact];
			},
		},
	});

export default createDurableSqliteAdapter;
