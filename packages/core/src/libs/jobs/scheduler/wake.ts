import constants from "../../../constants/constants.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import type LucidDatabase from "../../db/client/lucid-database.js";
import QueryWritePlugin from "../../db/client/query/write-plugin.js";
import logger from "../../logger/index.js";
import type { AdapterRuntimeContext } from "../../runtime/types.js";

/**
 * With a runtime scheduler, returns a copy of `db` whose writes wake it: straight after a write
 * outside a transaction, and after the root commit inside one. `getContext` gives the context the
 * runtime receives. Without a scheduler `db` comes back as is, so queries cost nothing extra.
 */
export const trackSchedulerWrites = (
	db: LucidDatabase,
	props: {
		runtimeContext: AdapterRuntimeContext | undefined;
		getContext: () => ServiceContext;
	},
) => {
	const scheduler = props.runtimeContext?.scheduler;
	if (!scheduler) return db;

	if (db.findPlugin(QueryWritePlugin)) return db;

	return db.withPlugin(
		new QueryWritePlugin(() => {
			// oxlint-disable-next-line lucid/comments -- async wrapper turns a sync throw into a rejection
			// the async wrapper turns a throw into a rejection, so a failed wake is only logged
			void (async () => scheduler.wake(props.getContext()))().catch(
				(error: unknown) => {
					logger.error({
						error,
						event: "jobs.scheduler.wake.failed",
						message: "The runtime scheduler could not be woken",
						scope: constants.logScopes.scheduler,
					});
				},
			);
		}),
	);
};

/**
 * Returns `db` without write tracking, for the scheduler tick's own work. Contexts built from it,
 * including jobs the tick runs in process, don't wake the scheduler either.
 */
export const ignoreSchedulerWrites = (db: LucidDatabase) => {
	const writes = db.findPlugin(QueryWritePlugin);
	return writes ? db.withoutPlugin(writes) : db;
};
