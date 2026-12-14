import constants from "../../../constants/constants.js";
import { isTerminalRunStatus } from "../../../libs/agent/run-status.js";
import executeHooks from "../../../libs/hooks/execute-hooks.js";
import logger from "../../../libs/logger/index.js";
import getActor from "../../../libs/permission/get-actor.js";
import { AgentRunsRepository } from "../../../libs/repositories/index.js";
import { startTransaction } from "../../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../../utils/services/types.js";

/** Runs final hooks in a savepoint so a failed hook cannot undo completion. */
const executeRunFinishedHooks: ServiceFn<
	[{ runId: string }],
	undefined
> = async (context, data) => {
	if (!context.config.hooks.some((hook) => hook.service === "agents")) {
		return { error: undefined, data: undefined };
	}

	const report = (error: unknown) => {
		logger.error({
			error,
			message: "Agent run finished hooks failed",
			scope: constants.logScopes.ai,
			data: { runId: data.runId },
		});
	};
	try {
		await using tx = await startTransaction(context);
		const AgentRuns = new AgentRunsRepository(tx.context.db);
		const runRes = await AgentRuns.selectFinished(data.runId);
		if (runRes.error) {
			report(runRes.error);
			return { error: undefined, data: undefined };
		}

		const run = runRes.data;
		if (!run || !isTerminalRunStatus(run.status)) {
			return { error: undefined, data: undefined };
		}
		const executed = await executeHooks(
			tx.context,
			{
				service: "agents",
				event: "afterRunFinish",
				config: context.config,
				onError: report,
			},
			{
				meta: {
					actor: getActor({ userId: run.user_id, agentRunId: run.id }),
				},
				data: {
					runId: run.id,
					conversationId: run.conversation_id,
					agentKey: run.agent_key,
					routineId: run.routine_id,
					status: run.status,
					result:
						run.status === "completed" && run.outcome && run.summary !== null
							? { outcome: run.outcome, summary: run.summary }
							: null,
					errorMessage: run.error_message,
				},
			},
		);
		if (executed.error) report(executed.error);
		else await tx.commit();
	} catch (error) {
		report(error);
	}

	return { error: undefined, data: undefined };
};

export default executeRunFinishedHooks;
