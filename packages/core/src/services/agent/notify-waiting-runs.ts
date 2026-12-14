import constants from "../../constants/constants.js";
import { checkpointSchema } from "../../libs/agent/types.js";
import logger from "../../libs/logger/index.js";
import { AgentRunsRepository } from "../../libs/repositories/index.js";
import { startTransaction } from "../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../utils/services/types.js";
import upsertNotification from "../notifications/upsert.js";
import notificationExcerpt from "./helpers/notification-excerpt.js";
import { inputNeededNotification } from "./notifications/input-needed.js";
import { agentNotificationKeys } from "./notifications/keys.js";

/**
 * Tells people about runs that have waited on them for a while. The delay
 * leaves anyone still in the chat time to answer first. Each wait is told
 * once, and answering resolves it. A notification that fails is logged and
 * retried on the next tick.
 */
const notifyWaitingRuns: ServiceFn<[], number> = async (context) => {
	const AgentRuns = new AgentRunsRepository(context.db);

	const waiting = await AgentRuns.selectUnnotifiedWaiting({
		waitingBefore: new Date(
			Date.now() - constants.agent.inputNotifyDelayMs,
		).toISOString(),
		//* Screen calls are answered by the browser or expired by expireScreenCalls.
		screen: false,
		limit: constants.agent.batchSize,
	});
	if (waiting.error) return waiting;

	let notified = 0;

	for (const run of waiting.data) {
		const checkpoint = checkpointSchema.safeParse(run.checkpoint);
		const interaction = checkpoint.success
			? checkpoint.data.pending?.widget.interaction
			: undefined;
		const userId = run.user_id;

		const report = (error: unknown) => {
			logger.error({
				error,
				message: "Agent input notification could not be sent",
				scope: constants.logScopes.ai,
				data: { runId: run.id },
			});
		};
		try {
			await using tx = await startTransaction(context);
			const Runs = new AgentRunsRepository(tx.context.db);
			//* Mark first so overlapping ticks cannot both notify.
			const marked = await Runs.markInputNotified({
				runId: run.id,
				executionVersion: run.execution_version,
				now: new Date().toISOString(),
			});
			if (marked.error) {
				report(marked.error);
				continue;
			}
			//* A run with nothing to ask should not be picked again.
			if (!marked.data || !interaction || userId === null) {
				await tx.commit();
				continue;
			}

			const sent = await upsertNotification(tx.context, {
				definition: inputNeededNotification,
				key: agentNotificationKeys.input(run.conversation_id),
				fingerprint: interaction.id,
				recipients: [userId],
				data: {
					conversationId: run.conversation_id,
					title: run.title,
					excerpt: notificationExcerpt(context.translate(interaction.title)),
				},
			});
			if (sent.error) {
				report(sent.error);
				continue;
			}
			await tx.commit();
			notified++;
		} catch (error) {
			report(error);
		}
	}

	return { error: undefined, data: notified };
};

export default notifyWaitingRuns;
