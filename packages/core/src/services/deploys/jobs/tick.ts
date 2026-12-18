import z from "zod";
import constants from "../../../constants/constants.js";
import defineJob from "../../../libs/jobs/define-job.js";
import type { JobService } from "../../../libs/jobs/types.js";
import logger from "../../../libs/logger/index.js";
import { LucidError } from "../../../utils/errors/index.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import checkRuns from "../check-runs.js";
import dispatchTriggers from "../dispatch-triggers.js";
import expireRuns from "../expire-runs.js";
import getNextWorkAt from "../get-next-work-at.js";
import startQueuedRuns from "../start-queued-runs.js";

/** Times out stuck runs, turns quiet triggers into runs, starts queued runs and checks running ones. */
const tick: JobService = async ({ context }) => {
	//* log returned service errors and continue with later steps
	for (const step of [
		expireRuns,
		dispatchTriggers,
		startQueuedRuns,
		checkRuns,
	]) {
		const result = await step(context);
		if (result.error) {
			logger.error({
				message: `Deploy tick step ${step.name} failed: ${context.translate(result.error.message)}`,
				scope: constants.logScopes.deploys,
			});
		}
	}

	return { error: undefined, data: undefined };
};

/** When the deploy tick next has work, or `null` when it has none. */
const nextDeployWorkAt = async (context: ServiceContext) => {
	const nextRes = await getNextWorkAt(context);
	if (nextRes.error) throw new LucidError(nextRes.error);
	return nextRes.data;
};

/**
 * Runs the deploy tick in each minute with deploy work due, so an idle site stores no job for it.
 * Registered only when deploys are configured.
 */
export const deploysTickJob = defineJob({
	key: "core:tick-deploys",
	version: 1,
	input: z.null(),
	notifyOnFailure: false,
	schedules: [
		{
			key: "automatic",
			cron: "* * * * *",
			timezone: "UTC",
			input: null,
			when: async ({ context }) => {
				const workAt = await nextDeployWorkAt(context);
				return workAt !== null && workAt.getTime() <= Date.now();
			},
			nextWorkAt: ({ context }) => nextDeployWorkAt(context),
		},
	],
	handler: async (args) => {
		const result = await tick(args);
		if (result.error) throw new LucidError(result.error);
	},
});
