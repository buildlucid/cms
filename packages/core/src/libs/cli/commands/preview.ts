import path from "node:path";
import { type PreviewServer, preview } from "vite";
import getConfigPath from "../../config/get-config-path.js";
import createCommandTelemetryReporter, {
	type CommandTelemetryReporter,
} from "../../telemetry/command-reporter.js";
import type { TelemetryStage } from "../../telemetry/types.js";
import assertNoHost from "../../vite/assert-no-host.js";
import loadProject from "../../vite/load-project.js";
import runMigrateTask from "../../vite/run-migrate-task.js";
import cliLogger from "../logger.js";
import buildProject from "../services/build-project.js";
import createViteConfig from "../services/create-vite-config.js";
import getSetupLink from "../services/get-setup-link.js";
import { getServerUrl, logServerReady } from "../services/server-logger.js";
import startTaskServer from "../services/start-task-server.js";
import updateAvailable from "../services/update-available.js";
import cliSpinner from "../spinner.js";

/** Runs migrations, builds and serves the same production project through the runtime adapter, with a setup link while no account exists. */
const previewCommand = async () => {
	const commandStartedAt = Date.now();
	let server: PreviewServer | undefined;
	let packageUpdates:
		| Promise<Awaited<ReturnType<typeof updateAvailable>> | undefined>
		| undefined;
	let telemetryReporter: CommandTelemetryReporter | undefined;
	let stage: TelemetryStage = "migration";

	try {
		const configPath = getConfigPath(process.cwd());

		// A framework serves the project instead, so it fails before running migrations.
		await assertNoHost(path.dirname(configPath));

		// Use Vite's build default even though the task server starts first.
		process.env.NODE_ENV ??= "production";
		cliSpinner.start("Loading project");
		const previewProject = await loadProject(configPath, "production");
		const tasks = await startTaskServer({ previewProject });
		cliSpinner.start("Running migrations");
		let migration: Awaited<ReturnType<typeof runMigrateTask>>;
		let setupLink: string | undefined;
		try {
			migration = await runMigrateTask(tasks.run, { quiet: true });
			// The task server closes before the build, so the link is created now and printed once the server starts.
			if (migration.status === "complete") {
				setupLink = await getSetupLink(tasks.run);
			}
		} finally {
			await tasks.close();
		}
		// Exits as `lucidcms migrate` does: a failure or nobody to ask is an error, declining isn't.
		if (migration.status !== "complete") {
			cliSpinner.stop();
			process.exit(
				migration.status === "declined" && !migration.unanswered ? 0 : 1,
			);
		}

		stage = "runtime_build";
		const project = await buildProject({
			previewProject,
			silent: false,
			onProject: (loaded) => {
				packageUpdates = updateAvailable({
					config: loaded.config,
					runtimeContext: loaded.runtimeContext,
				}).catch(() => undefined);
				telemetryReporter = createCommandTelemetryReporter({
					config: loaded.config,
					env: loaded.env,
					runtimeContext: loaded.runtimeContext,
					projectRoot: loaded.projectRoot,
					//* the telemetry service still names this command `serve`
					command: "serve",
					startedAt: commandStartedAt,
				});
			},
		});

		stage = "server_listen";
		cliSpinner.start("Starting the server");
		// The build just prepared the project.
		server = await preview(
			createViteConfig({
				previewProject,
				mode: "production",
				logLevel: "warn",
				prepare: false,
				admin: false,
			}),
		);

		logServerReady({
			url: getServerUrl(server.resolvedUrls, server.httpServer.address()),
			config: project.config,
			apiDocs: project.config.http.docs.enabled,
			heading: "Previewing the build",
			setupLink,
		});

		void telemetryReporter?.report({ outcome: "succeeded", stage });
		void packageUpdates?.then((update) => update?.renderUpdateBox());
	} catch (error) {
		cliSpinner.stop();
		await server?.close();

		if (error instanceof Error) {
			cliLogger.errorInstance(error, "Failed to preview the build");
		} else {
			cliLogger.error("Failed to preview the build", "Unknown error");
		}

		await telemetryReporter?.report({ outcome: "failed", stage });
		process.exit(1);
	}

	let closing = false;
	const shutdown = async () => {
		if (closing) return;
		closing = true;
		await server?.close();
		process.exit(0);
	};

	process.on("SIGINT", shutdown);
	process.on("SIGTERM", shutdown);
};

export default previewCommand;
