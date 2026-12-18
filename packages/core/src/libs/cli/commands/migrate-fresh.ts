import runMigrateTask from "../../vite/run-migrate-task.js";
import cliLogger from "../logger.js";
import confirmCommand from "../services/confirm-command.js";
import getSetupLink from "../services/get-setup-link.js";
import isInteractiveTerminal from "../services/is-interactive-terminal.js";
import logSetupLink from "../services/log-setup-link.js";
import runTaskCommand from "../services/run-task-command.js";
import type { TaskServerOptions } from "../services/start-task-server.js";

/** Drops every database table and runs all migrations again in the runtime, after confirming unless `--yes` is passed. In an interactive terminal outside CI, prints a setup link for the first account afterwards. */
const migrateFreshCommand = (options?: { yes?: boolean } & TaskServerOptions) =>
	runTaskCommand(
		"Fresh migration failed",
		async (run, elapsed) => {
			cliLogger.warn(
				"This will drop all database tables and re-run all migrations",
			);

			const proceed = await confirmCommand({
				message:
					"Are you sure you want to fresh migrate the database? This will drop ALL tables and re-run migrations. This action cannot be undone.",
				yes: options?.yes,
			});
			if (!proceed) {
				cliLogger.info("Fresh migration canceled");
				return 0;
			}

			cliLogger.info("Dropping all database tables...");
			await run("migrate:reset", {});

			const result = await runMigrateTask(run, {
				skipSyncSteps: false,
				allowDestructive: true,
			});
			if (result.status !== "complete") return 1;

			// Only a terminal gets a link, so CI and piped output never log one or replace a live one.
			const setupLink = isInteractiveTerminal()
				? await getSetupLink(run)
				: undefined;

			cliLogger.log(
				cliLogger.createBadge("LUCID CMS"),
				"Fresh migration completed",
				cliLogger.color.green("successfully"),
				"in",
				cliLogger.color.green(cliLogger.formatMilliseconds(elapsed())),
				{ spaceAfter: setupLink === undefined, spaceBefore: true },
			);
			if (setupLink) logSetupLink(setupLink, { spaceAfter: true });
			return 0;
		},
		options,
	);

export default migrateFreshCommand;
