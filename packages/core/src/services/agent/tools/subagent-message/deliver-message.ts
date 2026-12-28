import type { LucidAgentConversations } from "../../../../libs/db/tables/agent-conversations.js";
import type { Select } from "../../../../libs/db/types.js";
import {
	AgentConversationsRepository,
	AgentInputsRepository,
	AgentRunsRepository,
} from "../../../../libs/repositories/index.js";
import type { ServiceFn } from "../../../../utils/services/types.js";
import advanceInputs from "../../helpers/advance-inputs.js";
import enqueueRun from "../../helpers/enqueue-run.js";
import startRun from "../../helpers/start-run.js";
import checkSubagentLimit from "../../helpers/subagents/check-subagent-limit.js";
import type { SubagentMessageDelivery } from "./schema.js";

/**
 * Steers the sub-agent's active run, queues the message behind it or starts a follow-up run, and
 * returns which. A `messageId` that was already delivered returns its first result.
 */
const deliverMessage: ServiceFn<
	[
		{
			messageId: string;
			/** The conversation the sub-agent was started from. */
			parentConversationId: string;
			subagent: Pick<
				Select<LucidAgentConversations>,
				"id" | "active_run_id" | "queue_paused"
			>;
			userId: number | null;
			text: string;
			timezone: string | null;
		},
	],
	SubagentMessageDelivery
> = async (context, data) => {
	const Runs = new AgentRunsRepository(context.db);
	const Inputs = new AgentInputsRepository(context.db);
	const Conversations = new AgentConversationsRepository(context.db);

	const [receipt, followUp] = await Promise.all([
		Inputs.selectSingle({
			select: ["target_run_id"],
			where: [{ key: "id", operator: "=", value: data.messageId }],
		}),
		Runs.selectSingle({
			select: ["id"],
			where: [{ key: "id", operator: "=", value: data.messageId }],
		}),
	]);
	if (receipt.error) return receipt;
	if (followUp.error) return followUp;
	if (receipt.data) {
		return {
			error: undefined,
			data: receipt.data.target_run_id ? "steer" : "queued",
		};
	}
	if (followUp.data) return { error: undefined, data: "follow-up" };

	const activeRunId = data.subagent.active_run_id;
	if (activeRunId) {
		const active = await Runs.selectSingle({
			select: ["user_id"],
			where: [{ key: "id", operator: "=", value: activeRunId }],
		});
		if (active.error) return active;
		const steer =
			active.data !== undefined && active.data.user_id === data.userId;

		const submitted = await Inputs.submit({
			id: data.messageId,
			conversationId: data.subagent.id,
			userId: data.userId,
			source: "parent",
			text: data.text,
			timezone: data.timezone ?? undefined,
			targetRunId: steer ? activeRunId : null,
		});
		if (submitted.error) return submitted;

		const advanced = await advanceInputs(context, {
			conversationId: data.subagent.id,
		});
		if (advanced.error) return advanced;

		return { error: undefined, data: steer ? "steer" : "queued" };
	}

	const limited = await checkSubagentLimit(context, {
		conversationId: data.parentConversationId,
	});
	if (limited.error) return limited;

	if (data.subagent.queue_paused) {
		const resumed = await Conversations.resumeQueue({
			conversationId: data.subagent.id,
		});
		if (resumed.error) return resumed;
	}

	const run = await startRun(context, {
		conversationId: data.subagent.id,
		userId: data.userId,
		runId: data.messageId,
		text: data.text,
		timezone: data.timezone,
		source: "parent",
	});
	if (run.error) return run;

	const queued = await enqueueRun(context, {
		runId: data.messageId,
		userId: data.userId,
	});
	if (queued.error) return queued;

	return { error: undefined, data: "follow-up" };
};

export default deliverMessage;
