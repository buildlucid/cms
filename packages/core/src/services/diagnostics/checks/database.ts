import constants from "../../../constants/constants.js";
import type { DiagnosticCheckStep } from "../../../types/response.js";
import { formatBytes } from "../../../utils/helpers/index.js";
import type { ServiceFn } from "../../../utils/services/types.js";
import getDatabaseStorageUsage from "../helpers/get-database-storage-usage.js";
import runStep from "../helpers/run-step.js";
import type { DiagnosticCheckOutcome } from "./types.js";

/** Runs a trivial query against the database. When the adapter knows its size limit, fails a storage step once the database nears it. */
const databaseCheck: ServiceFn<[], DiagnosticCheckOutcome> = async (
	context,
) => {
	const steps: DiagnosticCheckStep[] = [
		await runStep("query", () =>
			context.db.kysely
				.selectNoFrom((eb) => eb.val(1).as("diagnostics"))
				.executeTakeFirstOrThrow(),
		),
	];

	const storage = await getDatabaseStorageUsage(context);
	if (storage?.limitBytes) {
		const percent = Math.floor((storage.usedBytes / storage.limitBytes) * 100);
		steps.push({
			name: "storage",
			error:
				percent < constants.db.storageFailPercent
					? null
					: context.translate(
							"server:core.diagnostics.checks.database.storage",
							{
								data: {
									used: formatBytes(storage.usedBytes, { decimal: true }),
									limit: formatBytes(storage.limitBytes, { decimal: true }),
									percent,
								},
							},
						),
		});
	}

	const pool = context.db.getPoolStats?.();
	return {
		error: undefined,
		data: {
			adapter: context.config.db.adapter,
			steps,
			message: pool
				? context.translate("server:core.diagnostics.checks.database.pool", {
						data: pool,
					})
				: undefined,
		},
	};
};

export default databaseCheck;
