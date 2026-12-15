import constants from "../../../constants/constants.js";
import logger from "../../../libs/logger/index.js";
import { transactional } from "../../../utils/services/transactions/index.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import upsertNotification from "../../notifications/upsert.js";
import { jobFailedNotification } from "../notifications/job-failed.js";
import { jobNotificationKeys } from "../notifications/keys.js";
import notifiesOnFailure from "./notifies-on-failure.js";

const notify = transactional(upsertNotification, { isolate: true });

/**
 * Notifies job readers of permanent failure, refreshing an existing notification for the same job name.
 * @remarks Notification errors are logged without changing the job outcome.
 */
const notifyFailure = async (
	context: ServiceContext,
	props: {
		job: { job_id: string; job_key: string; job_version: number };
		errorMessage: string;
	},
) => {
	if (!notifiesOnFailure(context, props.job)) return;

	const notified = await notify(context, {
		definition: jobFailedNotification,
		key: jobNotificationKeys.failed(props.job.job_key),
		data: {
			jobId: props.job.job_id,
			jobKey: props.job.job_key,
			errorMessage: props.errorMessage,
		},
	}).catch((error: unknown) => ({ error, data: undefined }));
	if (notified.error) {
		logger.error({
			error: notified.error,
			event: "jobs.failure-notification.failed",
			message: "A job failure notification could not be sent",
			scope: constants.logScopes.jobs,
			data: { jobId: props.job.job_id, jobKey: props.job.job_key },
		});
	}
};

export default notifyFailure;
