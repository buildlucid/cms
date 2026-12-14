import constants from "../../constants/constants.js";
import { pendingWaitingFor } from "../../libs/agent/interactions.js";
import { checkpointSchema } from "../../libs/agent/types.js";
import logger from "../../libs/logger/index.js";
import {
	AgentConversationsRepository,
	AgentInputsRepository,
	AgentRunsRepository,
} from "../../libs/repositories/index.js";
import {
	transactional,
	startTransaction,
} from "../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../utils/services/types.js";
import enqueueRun from "./helpers/enqueue-run.js";
import executeRunFinishedHooks from "./helpers/execute-run-finished-hooks.js";
import notifyRoutineRun from "./helpers/notify-routine-run.js";
import stopSubagents from "./helpers/subagents/stop-subagents.js";
import wakeParent from "./helpers/subagents/wake-parent.js";

type RecoverableRun = NonNullable<
	Awaited<ReturnType<AgentRunsRepository["selectRecoverable"]>>["data"]
>[number];

/** Ends a stalled run and releases its conversation in the same transaction. */
const endRun: ServiceFn<
	[{ run: RecoverableRun; now: string; subagent: boolean }],
	undefined
> = async (context, { run, now, subagent }) => {
	const AgentRuns = new AgentRunsRepository(context.db);
	const AgentConversations = new AgentConversationsRepository(context.db);
	const message = context.translate("server:agent.run.recovery.failed");

	const moved = await AgentRuns.transition({
		runId: run.id,
		from: ["queued", "interrupted"],
		status: "failed",
		errorMessage: message,
		now,
	});
	if (moved.error) return moved;
	if (!moved.data) return { error: undefined, data: undefined };

	//* a sub-agent's queue only holds its parent's messages, which carry on
	if (!subagent) {
		const paused = await AgentConversations.pauseQueue({
			conversationId: run.conversation_id,
			runId: run.id,
		});
		if (paused.error) return paused;
	}

	const released = await AgentConversations.releaseRun({
		conversationId: run.conversation_id,
		runId: run.id,
		updatedAt: now,
	});
	if (released.error) return released;

	if (run.routine_id) {
		await notifyRoutineRun(context, {
			runId: run.id,
			routineId: run.routine_id,
			conversationId: run.conversation_id,
			result: { status: "failed", message },
		});
	}

	await executeRunFinishedHooks(context, { runId: run.id });

	//* a sub-agent tells its parent it's done. Other runs stop their sub-agents, however they end
	if (subagent) {
		await wakeParent(context, { conversationId: run.conversation_id });
	} else {
		const stopped = await stopSubagents(context, {
			conversationId: run.conversation_id,
		});
		if (stopped.error) return stopped;
	}

	return { error: undefined, data: undefined };
};
const failRun = transactional(endRun);

/** Requeues interrupted runs and returns unanswered questions to waiting. */
const recoverRuns: ServiceFn<[], number> = async (context) => {
	const now = new Date().toISOString();
	const runs = new AgentRunsRepository(context.db);
	const conversations = new AgentConversationsRepository(context.db);
	const Inputs = new AgentInputsRepository(context.db);

	const expired = await runs.interruptExpired({ now });
	if (expired.error) return expired;

	const released = await conversations.releaseFinishedClaims({
		now,
		staleBefore: new Date(Date.now() - constants.agent.leaseMs).toISOString(),
	});
	if (released.error) return released;

	const stalled = await runs.selectRecoverable({
		staleBefore: new Date(
			Date.now() - constants.agent.staleQueuedMs,
		).toISOString(),
		limit: constants.agent.batchSize,
	});
	if (stalled.error) return stalled;

	let recovered = 0;

	for (const run of stalled.data) {
		//* a run stopped while its question was unanswered can only continue with that answer, which an agent runner may
		//* still hold for a retry, so it waits again unless a steer replaces the answer
		const checkpoint = checkpointSchema.safeParse(run.checkpoint);
		if (checkpoint.data?.pending && !checkpoint.data.pending.answer) {
			const inputs = await Inputs.selectDeliverable(run.conversation_id);
			if (inputs.error) {
				logger.error({
					message: `Agent run ${run.id} could not check for a steer: ${context.translate(inputs.error.message)}`,
					scope: constants.logScopes.ai,
				});
				continue;
			}

			if (!inputs.data.some((input) => input.target_run_id === run.id)) {
				const waiting = await runs.transition({
					runId: run.id,
					from: ["queued", "interrupted"],
					status: "waiting",
					waitingFor: pendingWaitingFor(checkpoint.data.pending),
					now,
				});
				if (waiting.error) {
					logger.error({
						message: `Agent run ${run.id} could not wait for its answer again: ${context.translate(waiting.error.message)}`,
						scope: constants.logScopes.ai,
					});
				}

				continue;
			}
		}

		if (run.recoveries >= constants.agent.limits.recoveries) {
			const failed = await failRun(context, {
				run,
				now,
				subagent: checkpoint.data?.mode === "subagent",
			});
			if (failed.error) {
				logger.error({
					message: `Agent run ${run.id} could not be failed: ${context.translate(failed.error.message)}`,
					scope: constants.logScopes.ai,
				});
			}

			continue;
		}

		await using tx = await startTransaction(context);
		const AgentRuns = new AgentRunsRepository(tx.context.db);
		const moved = await AgentRuns.transition({
			runId: run.id,
			from: ["queued", "interrupted"],
			status: "queued",
			recovered: true,
			now,
		});
		const queued = moved.data
			? await enqueueRun(tx.context, { runId: run.id, userId: run.user_id })
			: undefined;
		const error = moved.error ?? queued?.error;
		if (error) {
			logger.error({
				message: `Agent run ${run.id} could not be requeued: ${context.translate(error.message)}`,
				scope: constants.logScopes.ai,
			});
			continue;
		}
		await tx.commit();
		if (queued) recovered++;
	}

	return { error: undefined, data: recovered };
};

export default recoverRuns;
