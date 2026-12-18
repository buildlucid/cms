import type { DatabaseConnection } from "../../db/types.js";
import type { LucidHost } from "../create-lucid-host.js";
import type { EnvironmentVariables, LucidBuildResources } from "../types.js";

/** What a runtime task runs with inside the server environment. */
export type RuntimeTaskContext = {
	host: LucidHost;
	/** The invocation's environment, for runtimes that pass bindings per request. */
	env: EnvironmentVariables | undefined;
	/** The project's migration and seed files. */
	resources: LucidBuildResources;
	/** Opens the task's database connection lazily, which the runner destroys when the task finishes. */
	connect: () => Promise<DatabaseConnection>;
};
