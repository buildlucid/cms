import { createDatabaseAdapterCreator } from "@lucidcms/core/extension";
import { DurableSqliteAdapter } from "./adapter.js";
import createDurableSqliteAdapter from "./utils/create-adapter.js";

export { DurableSqliteAdapter };

/** Binds a SQLite-backed Durable Object in the current Worker or a named Worker. Pass options or an environment callback. */
export const durableSqlite = createDatabaseAdapterCreator(
	createDurableSqliteAdapter,
	createDurableSqliteAdapter(),
);
