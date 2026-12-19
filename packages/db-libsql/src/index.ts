import { createDatabaseAdapterCreator } from "@lucidcms/core/extension";
import { LibsqlAdapter } from "./adapter.js";
import type { LibsqlAdapterCreator } from "./types.js";
import createLibsqlAdapter from "./utils/create-adapter.js";

export { LibsqlAdapter };

/** Uses libSQL. With no options, reads LIBSQL_URL and optional LIBSQL_AUTH_TOKEN. Pass options or an environment callback to override them. */
export const libsql = createDatabaseAdapterCreator(createLibsqlAdapter, {
	adapter: "libsql",
	resolve: () => new LibsqlAdapter(),
}) as LibsqlAdapterCreator;
