import constants from "../../../constants/constants.js";
import { enqueueJob } from "../../../libs/jobs/enqueue.js";
import logger from "../../../libs/logger/index.js";
import { AgentConversationsRepository } from "../../../libs/repositories/index.js";
import { startTransaction } from "../../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../../utils/services/types.js";
import checkFeatureEnabled from "../../ai/checks/check-feature-enabled.js";
import { generateAgentTitleJob } from "../jobs/generate-title.js";

/** Queues a durable job for provisional chat titles when configuration and organization permissions allow it. */
const enqueueTitle: ServiceFn<
	[
		{
			conversationId: string;
			userId: number | null;
			scope: "first-message" | "conversation";
			runId?: string;
		},
	],
	undefined
> = async (context, input) => {
	const enabled = await checkFeatureEnabled(context, { feature: "chatTitles" });
	if (enabled.error) return { error: undefined, data: undefined };

	const report = (error: unknown) => {
		logger.error({
			error,
			message: "Agent title job could not be queued",
			scope: constants.logScopes.ai,
			data: { conversationId: input.conversationId },
		});
	};
	const requestedAt = new Date().toISOString();
	try {
		await using tx = await startTransaction(context);
		const AgentConversations = new AgentConversationsRepository(tx.context.db);
		const started = await AgentConversations.beginTitleGeneration({
			conversationId: input.conversationId,
			requestedAt,
		});
		const queued = started.data
			? await enqueueJob(tx.context, {
					job: generateAgentTitleJob,
					payload: {
						conversationId: input.conversationId,
						requestedAt,
						scope: input.scope,
						...(input.runId ? { runId: input.runId } : {}),
					},
					options: { createdByUserId: input.userId ?? undefined },
				})
			: undefined;
		const error = started.error ?? queued?.error;
		if (error) report(error);
		else await tx.commit();
	} catch (error) {
		report(error);
	}

	return { error: undefined, data: undefined };
};

export default enqueueTitle;
