import type z from "zod";
import { copy } from "../../../../libs/i18n/index.js";
import type {
	AgentToolExecution,
	AgentToolResult,
} from "../../../../libs/tools/types.js";
import hashUuid from "../../../../utils/helpers/hash-uuid.js";
import { transactional } from "../../../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../../../utils/services/types.js";
import checkParentRunning from "../../helpers/subagents/check-parent-running.js";
import getRunTimezone from "../../helpers/subagents/get-run-timezone.js";
import resolveSubagent from "../../helpers/subagents/resolve-subagent.js";
import deliverMessage from "./deliver-message.js";
import type { inputSchema, outputSchema } from "./schema.js";

/**
 * Steers an active sub-agent or queues a follow-up. Runs acting for another person receive
 * follow-ups only.
 * @remarks Operation-derived message IDs prevent duplicate delivery on retry.
 */
const handler: ServiceFn<
	[{ input: z.output<typeof inputSchema>; execution: AgentToolExecution }],
	AgentToolResult<z.output<typeof outputSchema>>
> = async (context, { input, execution }) => {
	const running = await checkParentRunning(context, {
		runId: execution.run.id,
	});
	if (running.error) return running;

	const subagent = await resolveSubagent(context, {
		execution,
		subagentId: input.subagentId,
	});
	if (subagent.error) return subagent;

	const { principal } = execution.authority;
	const timezone = await getRunTimezone(context, { runId: execution.run.id });
	if (timezone.error) return timezone;

	const delivery = await deliverMessage(context, {
		messageId: hashUuid(`lucid-subagent-message:${execution.operationId}`),
		parentConversationId: execution.run.conversationId,
		subagent: subagent.data,
		userId: principal.type === "user" ? principal.userId : null,
		text: input.message,
		timezone: timezone.data,
	});
	if (delivery.error) return delivery;

	return {
		error: undefined,
		data: {
			output: { subagentId: subagent.data.id, delivery: delivery.data },
			summary: copy(
				delivery.data === "steer"
					? "admin:core.tools.lucid_subagents_message.summary.steer"
					: "admin:core.tools.lucid_subagents_message.summary",
				{ data: { title: subagent.data.title } },
			),
		},
	};
};

export default transactional(handler);
