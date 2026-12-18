import type { RuntimeTaskInput } from "../../runtime/tasks/index.js";
import runMigrateTask from "../../vite/run-migrate-task.js";
import cliLogger from "../logger.js";
import getSetupLink from "../services/get-setup-link.js";
import isInteractiveTerminal from "../services/is-interactive-terminal.js";
import logSetupLink from "../services/log-setup-link.js";
import runTaskCommand from "../services/run-task-command.js";
import type { TaskServerOptions } from "../services/start-task-server.js";

/**
 * Runs migrations with terminal approval where required. Fails if review is required but
 * unavailable. In an interactive terminal outside CI, prints a setup link while no account exists.
 */
const migrateCommand = (
	options?: RuntimeTaskInput<"migrate"> & TaskServerOptions,
) =>
	runTaskCommand(
		"Migration failed",
		async (run, elapsed) => {
			const result = await runMigrateTask(run, options);
			if (result.status === "declined") {
				return result.unanswered ? 1 : 0;
			}

			if (result.status === "failed") return 1;

			// Only a terminal gets a link, so CI and piped output never log one or replace a live one.
			const setupLink = isInteractiveTerminal()
				? await getSetupLink(run)
				: undefined;

			cliLogger.log(
				cliLogger.createBadge("LUCID CMS"),
				"Migrations completed",
				cliLogger.color.green("successfully"),
				"in",
				cliLogger.color.green(cliLogger.formatMilliseconds(elapsed())),
				{
					spaceAfter: setupLink === undefined,
					spaceBefore: true,
					silent: options?.quiet && !result.migrated,
				},
			);
			if (setupLink) logSetupLink(setupLink, { spaceAfter: true });
			return 0;
		},
		options,
	);

export default migrateCommand;
