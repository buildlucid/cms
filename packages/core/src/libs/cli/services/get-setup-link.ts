import type { RuntimeTaskClient } from "../../vite/create-task-client.js";
import cliLogger from "../logger.js";

/**
 * Asks the runtime for a setup link once migrations have run, for commands that print one while no
 * account exists. Resolves to undefined once one does. A failure is reported without failing the
 * command, as the link is extra there.
 */
const getSetupLink = async (run: RuntimeTaskClient) => {
	try {
		return await run("users:setup-link", {});
	} catch (error) {
		cliLogger.errorInstance(
			error instanceof Error ? error : new Error(String(error)),
			"Couldn't create a setup link",
		);
		return undefined;
	}
};

export default getSetupLink;
