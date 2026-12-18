import { LucidError } from "../../utils/errors/index.js";
import collectExternalMigrations from "../db/collect-external-migrations.js";
import type { DatabaseConnection } from "../db/types.js";
import type { LucidHost } from "./create-lucid-host.js";
import type { RuntimeTaskName, RuntimeTasks } from "./tasks/index.js";
import loadResourceModules from "./tasks/load-resource-modules.js";
import type { EnvironmentVariables, LucidBuildResources } from "./types.js";

/** Runs a task somewhere else, such as in the deployment for `--remote`, resolving with its result. */
export type RuntimeTaskForward = (
	name: RuntimeTaskName,
	input: unknown,
) => Promise<unknown>;

const isRuntimeTaskName = (
	tasks: RuntimeTasks,
	name: string,
): name is RuntimeTaskName => Object.hasOwn(tasks, name);

/**
 * Runs one of Lucid's runtime tasks by name with its raw input, for whichever route received it:
 * a dev server's task route or a deployment's private task entry. Rejects names Lucid doesn't
 * have with a 404 `LucidError`. Starts the host only for a task that runs here, so a forwarded
 * task needs nothing the host checks, such as secrets. The task's database connection opens on
 * first use and is always destroyed once it finishes.
 */
const runRuntimeTask = async (props: {
	/** Starts or reuses the host. A host that can't start fails the task with its reason. */
	getHost: () => Promise<LucidHost>;
	/** The invocation's environment, for runtimes that pass bindings per request. */
	env?: EnvironmentVariables;
	resources: LucidBuildResources;
	name: string;
	input: unknown;
	/** Sends the task elsewhere instead, unless the task always runs where its command runs. */
	forward?: RuntimeTaskForward;
}): Promise<unknown> => {
	// Keep the task registry and migration code out of the request path's static imports.
	const { default: runtimeTasks } = await import("./tasks/index.js");
	if (!isRuntimeTaskName(runtimeTasks, props.name)) {
		throw new LucidError({
			status: 404,
			message: `Lucid has no "${props.name}" task.`,
		});
	}

	const task = runtimeTasks[props.name];
	if (props.forward && !task.local) {
		return props.forward(props.name, props.input);
	}

	const host = await props.getHost();
	const { config } = host;
	let database: Promise<DatabaseConnection> | undefined;

	try {
		const env = host.resolveEnv(props.env);
		// Other tasks, including seed checks, only need the migration names registered by the host.
		if (props.name === "migrate" || props.name.startsWith("migrate:")) {
			config.db.registerExternalMigrations(
				collectExternalMigrations({
					definitions: config.migrations,
					modules: await loadResourceModules(props.resources.migrations),
				}),
			);
		}

		return await task.execute(
			{
				host,
				env,
				resources: props.resources,
				connect: () => {
					database ??= Promise.resolve(config.db.connect(env));
					return database;
				},
			},
			props.input,
		);
	} finally {
		await database?.then(
			(connection) => connection.destroy(),
			() => undefined,
		);
	}
};

export default runRuntimeTask;
