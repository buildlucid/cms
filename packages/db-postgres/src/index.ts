import { createDatabaseAdapterCreator } from "@lucidcms/core/extension";
import { PostgresAdapter } from "./adapter.js";
import type { PostgresAdapterCreator } from "./types.js";
import createPostgresAdapter from "./utils/create-adapter.js";

export { PostgresAdapter };

/** Uses PostgreSQL. With no options, reads DATABASE_URL. Pass connection options or an environment callback to override it. */
export const postgres = createDatabaseAdapterCreator(createPostgresAdapter, {
	adapter: "postgres",
	resolve: () => new PostgresAdapter(),
}) as PostgresAdapterCreator;
