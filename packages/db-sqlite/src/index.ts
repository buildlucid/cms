import { createDatabaseAdapterCreator } from "@lucidcms/core/extension";
import { SqliteAdapter } from "./adapter.js";
import type { SqliteAdapterCreator } from "./types.js";
import createSqliteAdapter from "./utils/create-adapter.js";

export { SqliteAdapter };

/** Uses a local SQLite file. With no options, opens ./db.sqlite. Pass a database path or an environment callback for custom settings. */
export const sqlite = createDatabaseAdapterCreator(createSqliteAdapter, {
	adapter: "sqlite",
	resolve: () => new SqliteAdapter(),
}) as SqliteAdapterCreator;
