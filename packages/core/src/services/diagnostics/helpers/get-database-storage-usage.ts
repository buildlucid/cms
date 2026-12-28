import type { DatabaseStorageUsage } from "../../../libs/db/types.js";
import logger from "../../../libs/logger/index.js";
import type { ServiceContext } from "../../../utils/services/types.js";

/** Reads the database's size through the adapter's hook. Null when the adapter has no hook or it fails, so diagnostics still load. */
const getDatabaseStorageUsage = async (
	context: ServiceContext,
): Promise<DatabaseStorageUsage | null> => {
	try {
		return (
			(await context.config.db.getStorageUsage?.(context.db.kysely)) ?? null
		);
	} catch (error) {
		logger.warn({
			error,
			event: "diagnostics.storage.failed",
			message: "Reading the database size failed",
		});
		return null;
	}
};

export default getDatabaseStorageUsage;
