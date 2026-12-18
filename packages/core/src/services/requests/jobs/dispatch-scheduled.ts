import z from "zod";
import formatter from "../../../libs/formatters/index.js";
import defineJob from "../../../libs/jobs/define-job.js";
import { RequestsRepository } from "../../../libs/repositories/index.js";
import { LucidError } from "../../../utils/errors/index.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import getQueueWindow from "../helpers/get-queue-window.js";
import scheduleRequest from "../helpers/schedule-request.js";

/** When an approved request next comes close enough to queue, or `null` when none waits. */
const nextQueueAt = async (context: ServiceContext) => {
	const Requests = new RequestsRepository(context.db);

	const nextRes = await Requests.selectNextUnqueuedSchedule();
	if (nextRes.error) throw new LucidError(nextRes.error);

	const scheduledAt = nextRes.data?.scheduled_at;
	if (!scheduledAt) return null;

	return new Date(
		Date.parse(formatter.formatDate(scheduledAt)) - getQueueWindow(context),
	);
};

/**
 * Queues scheduled requests once their time is close enough for the queue to hold them. Requests
 * due sooner are queued as they are scheduled or approved, so a quarter-hourly sweep of the
 * four-hour window is enough. Registered only when a collection allows scheduling.
 */
export const dispatchScheduledRequestsJob = defineJob({
	key: "core:dispatch-scheduled-requests",
	version: 1,
	input: z.null(),
	schedules: [
		{
			key: "automatic",
			cron: "*/15 * * * *",
			timezone: "UTC",
			input: null,
			//* only stores a job when an approved request has come into the window
			when: async ({ context }) => {
				const queueAt = await nextQueueAt(context);
				return queueAt !== null && queueAt.getTime() <= Date.now();
			},
			nextWorkAt: ({ context }) => nextQueueAt(context),
		},
	],
	handler: async ({ context }) => {
		const Requests = new RequestsRepository(context.db);
		const requestsRes = await Requests.selectMultiple({
			select: ["id"],
			where: [
				{ key: "status", operator: "=", value: "open" },
				{ key: "execution_job_id", operator: "is", value: null },
				{ key: "failure", operator: "is", value: null },
				{
					key: "scheduled_at",
					operator: "<=",
					value: new Date(Date.now() + getQueueWindow(context)).toISOString(),
				},
			],
		});
		if (requestsRes.error) throw new LucidError(requestsRes.error);

		for (const request of requestsRes.data ?? []) {
			const scheduleRes = await scheduleRequest(context, { id: request.id });
			if (scheduleRes.error) throw new LucidError(scheduleRes.error);
		}
	},
});
