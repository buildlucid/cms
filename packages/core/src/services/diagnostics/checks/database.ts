import type { ServiceFn } from "../../../utils/services/types.js";
import runStep from "../helpers/run-step.js";
import type { DiagnosticCheckOutcome } from "./types.js";

/** Runs a trivial query against the database. */
const databaseCheck: ServiceFn<[], DiagnosticCheckOutcome> = async (
	context,
) => {
	const query = await runStep("query", () =>
		context.db.kysely
			.selectNoFrom((eb) => eb.val(1).as("diagnostics"))
			.executeTakeFirstOrThrow(),
	);
	const pool = context.db.getPoolStats?.();
	return {
		error: undefined,
		data: {
			adapter: context.config.db.adapter,
			steps: [query],
			message: pool
				? context.translate("server:core.diagnostics.checks.database.pool", {
						data: pool,
					})
				: undefined,
		},
	};
};

export default databaseCheck;
