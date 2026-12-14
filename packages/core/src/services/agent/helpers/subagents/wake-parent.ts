import constants from "../../../../constants/constants.js";
import logger from "../../../../libs/logger/index.js";
import {
	AgentConversationsRepository,
	AgentRunsRepository,
} from "../../../../libs/repositories/index.js";
import {
	afterCommit,
	transactional,
} from "../../../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../../../utils/services/types.js";
import enqueueRun from "../enqueue-run.js";
import isSubagentWaitOver from "./is-subagent-wait-over.js";

/** Checks the parent's current wait before scheduling another run. */
const resumeParent: ServiceFn<[{ conversationId: string }], undefined> = async (
	context,
	input,
) => {
	const Conversations = new AgentConversationsRepository(context.db);
	const Runs = new AgentRunsRepository(context.db);

	const child = await Conversations.selectSingle({
		select: ["parent_conversation_id"],
		where: [{ key: "id", operator: "=", value: input.conversationId }],
	});
	if (child.error) return child;

	const parentId = child.data?.parent_conversation_id;
	if (!parentId) return { error: undefined, data: undefined };

	const parent = await Conversations.selectSingle({
		select: ["active_run_id"],
		where: [{ key: "id", operator: "=", value: parentId }],
	});
	if (parent.error) return parent;
	//* sub-agents stop when their parent's run ends, so an idle parent has nothing to hear
	if (!parent.data?.active_run_id) {
		return { error: undefined, data: undefined };
	}

	const run = await Runs.selectSingle({
		select: ["id", "status", "waiting_for", "checkpoint", "user_id"],
		where: [{ key: "id", operator: "=", value: parent.data.active_run_id }],
	});
	if (run.error) return run;
	//* a parent that's still working picks the result up when it next waits or ends its reply
	if (run.data?.status !== "waiting" || run.data.waiting_for !== "subagents") {
		return { error: undefined, data: undefined };
	}

	const over = await isSubagentWaitOver(context, {
		conversationId: parentId,
		checkpoint: run.data.checkpoint,
	});
	if (over.error) return over;
	if (!over.data) return { error: undefined, data: undefined };

	return enqueueRun(context, {
		runId: run.data.id,
		userId: run.data.user_id,
	});
};
const resume = transactional(resumeParent);

/** Checks after commit so a parent entering a wait cannot miss its child's result. */
const wakeParent: typeof resumeParent = async (context, input) => {
	await afterCommit(context, async (committed) => {
		const woken = await resume(committed, input);
		if (woken.error) {
			logger.error({
				message: `Agent sub-agent ${input.conversationId} could not wake its parent: ${context.translate(woken.error.message)}`,
				scope: constants.logScopes.ai,
			});
		}
	});

	return { error: undefined, data: undefined };
};

export default wakeParent;
