import cliLogger from "../cli/logger.js";
import type { RuntimeTaskClient } from "./create-task-client.js";

/**
 * Checks the deployed database's migrations for `lucidcms dev --remote` without running any, and
 * warns, naming what is pending, when it needs migrations or its history is unhealthy.
 */
const checkDeployedMigrations = async (run: RuntimeTaskClient) => {
	const status = await run("migrate:status", {});
	const { collections } = status;
	const collectionsFailed = "error" in collections;

	const pending = [
		...status.pending,
		...(collectionsFailed
			? []
			: collections.pending.map(
					({ collectionKey }) => `${collectionKey} (collection tables)`,
				)),
	];
	if (pending.length > 0) {
		cliLogger.warn(
			`The deployed database has ${pending.length} pending ${pending.length === 1 ? "migration" : "migrations"}, which the dev server doesn't run:`,
		);
		for (const name of pending) {
			cliLogger.log(name, { indent: 2, symbol: "child" });
		}
	}
	if (collectionsFailed) {
		cliLogger.warn(
			`Could not check the deployed database's collection migrations: ${collections.error}`,
		);
	}
	if (pending.length > 0 || collectionsFailed) {
		cliLogger.info(
			"Deploy, then run `lucidcms migrate --remote` to migrate it.",
		);
	}

	if (status.missing.length > 0) {
		cliLogger.warn(
			`The deployed database ran ${status.missing.length} Lucid ${status.missing.length === 1 ? "migration" : "migrations"} this project's Lucid version doesn't have:`,
		);
		for (const name of status.missing) {
			cliLogger.log(name, { indent: 2, symbol: "child" });
		}
		cliLogger.info(
			"Check the installed @lucidcms/core version matches the deployed site.",
		);
	}
};

export default checkDeployedMigrations;
