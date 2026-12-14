import type { AgentScreenResponse } from "@lucidcms/types";
import constants from "../../constants/constants.js";
import { checkpointSchema } from "../../libs/agent/types.js";
import logger from "../../libs/logger/index.js";
import { AgentRunsRepository } from "../../libs/repositories/index.js";
import { startTransaction } from "../../utils/services/transactions/index.js";
import type { ServiceFn } from "../../utils/services/types.js";
import enqueueRun from "./helpers/enqueue-run.js";

const closed = {
	status: "unavailable",
	reason: "closed",
} satisfies AgentScreenResponse;

/** Resumes expired screen calls with a closed response, marking runs as notified to prevent later ticks from repeating them. */
const expireScreenCalls: ServiceFn<[], number> = async (context) => {
	const AgentRuns = new AgentRunsRepository(context.db);

	const waiting = await AgentRuns.selectUnnotifiedWaiting({
		waitingBefore: new Date(
			Date.now() - constants.agent.screenCallTimeoutMs,
		).toISOString(),
		screen: true,
		limit: constants.agent.batchSize,
	});
	if (waiting.error) return waiting;

	let expired = 0;

	for (const run of waiting.data) {
		const checkpoint = checkpointSchema.safeParse(run.checkpoint);
		const widget = checkpoint.data?.pending?.widget;
		if (widget?.key !== constants.agent.widgets.screen) continue;

		await using tx = await startTransaction(context);
		const Runs = new AgentRunsRepository(tx.context.db);
		//* Skip runs whose execution version changed after selection.
		const marked = await Runs.markInputNotified({
			runId: run.id,
			executionVersion: run.execution_version,
			now: new Date().toISOString(),
		});
		const queued = marked.data
			? await enqueueRun(tx.context, {
					runId: run.id,
					userId: run.user_id,
					answer: { interactionId: widget.interaction.id, response: closed },
				})
			: undefined;
		const error = marked.error ?? queued?.error;
		if (error) {
			logger.error({
				error,
				message: "Agent screen call could not be expired",
				scope: constants.logScopes.ai,
				data: { runId: run.id },
			});
			continue;
		}
		await tx.commit();
		if (queued) expired++;
	}

	return { error: undefined, data: expired };
};

export default expireScreenCalls;
