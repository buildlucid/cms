import type { CloudflareDurableObjectArtifact } from "@lucidcms/cloudflare/types";
import { createDatabaseAdapterFactory } from "@lucidcms/core/extension";
import { ADAPTER_KEY, DATABASE_EXPORT, DEFAULT_BINDING } from "../constants.js";
import { DurableSqliteAdapter } from "../index.js";
import type { DurableSqliteAdapterOptions } from "../types.js";

/** Declares the namespace at build time and resolves its database for each invocation. */
const createDurableSqliteAdapter = (
	options: DurableSqliteAdapterOptions = {},
) => {
	const artifact: CloudflareDurableObjectArtifact = {
		type: "cloudflare:durable-object",
		custom: {
			binding: options.binding ?? DEFAULT_BINDING,
			exportName: DATABASE_EXPORT,
			service: "LucidSqliteService",
			...(options.worker
				? { worker: options.worker }
				: { module: "@lucidcms/durable-sqlite/worker" }),
		},
	};
	return createDatabaseAdapterFactory({
		adapter: ADAPTER_KEY,
		resolve: () => new DurableSqliteAdapter(options),
		hooks: { runtime: [artifact] },
	});
};

export default createDurableSqliteAdapter;
