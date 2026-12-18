import type { ServiceContext } from "../../../utils/services/types.js";

const QUEUE_WINDOW_MS = 4 * 60 * 60 * 1000;

/**
 * How far ahead a scheduled request's job is queued: four hours, or less when the queue adapter
 * can't hold a job that long. Later schedules wait for the dispatch job.
 */
const getQueueWindow = (context: ServiceContext) => {
	const support = context.queue.support;
	if (!support.delayedDelivery || support.maxDelayMs === null) {
		return QUEUE_WINDOW_MS;
	}
	return Math.min(support.maxDelayMs, QUEUE_WINDOW_MS);
};

export default getQueueWindow;
