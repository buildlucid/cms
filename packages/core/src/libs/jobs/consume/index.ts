import constants from "../../../constants/constants.js";
import resolveFailure from "../../../services/jobs/helpers/resolve-failure.js";
import { startTransaction } from "../../../utils/services/transactions/index.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import { copy } from "../../i18n/index.js";
import logger from "../../logger/index.js";
import { JobsRepository } from "../../repositories/index.js";
import { getJobDefinitionRuntime, getRegisteredJob } from "../registry.js";
import type {
	JobConsumptionResult,
	JobExecution,
	JobTrigger,
} from "../types.js";
import {
	type ClaimedJob,
	claimJob,
	renewJobLease,
	resolveUnclaimedDelivery,
	startLeaseHeartbeat,
} from "./lease.js";
import {
	completeJob,
	finishCancellation,
	handleFailure,
	toErrorMessage,
	toErrorStack,
} from "./outcomes.js";

type JobRuntime = ReturnType<typeof getJobDefinitionRuntime>;

/** Saves a job's writes and completion together while it owns the lease. */
const executeTransactionalJob = async (
	context: ServiceContext,
	job: ClaimedJob,
	runtime: JobRuntime,
	execution: JobExecution,
): Promise<
	| Awaited<ReturnType<JobRuntime["execute"]>>
	| { type: "lease-lost" }
	| { type: "retry-transport" }
> => {
	await using tx = await startTransaction(context);
	const renewed = await renewJobLease(tx.context, job);
	if (renewed.error) return { type: "retry-transport" };
	if (!renewed.data) return { type: "lease-lost" };

	const handled = await runtime.execute(tx.context, job.payload, execution);
	if (handled.type !== "success") return handled;

	const Jobs = new JobsRepository(tx.context.db);
	const completed = await Jobs.completeClaimed({
		jobId: job.job_id,
		leaseToken: job.lease_token,
		now: new Date().toISOString(),
	});
	if (completed.error) return { type: "retry-transport" };
	if (!completed.data) return { type: "lease-lost" };
	await tx.commit();
	return handled;
};

/** Rebuilds the trigger metadata stored against a durable job. */
const resolveTrigger = (job: ClaimedJob): JobTrigger => {
	if (
		job.trigger_type !== "schedule" ||
		job.schedule_key === null ||
		job.scheduled_for === null
	) {
		return { type: "enqueue" };
	}

	return {
		type: "schedule",
		scheduleKey: job.schedule_key,
		scheduledFor:
			job.scheduled_for instanceof Date
				? job.scheduled_for.toISOString()
				: job.scheduled_for,
	};
};

/**
 * Runs one durable job attempt. Transports retry only `retry-transport`; acknowledge all other
 * outcomes.
 */
export const consumeJob = async (
	context: ServiceContext,
	props: { jobId: string },
): Promise<JobConsumptionResult> => {
	const claimed = await claimJob(context, {
		jobId: props.jobId,
		now: new Date(),
	});
	if (claimed.error) return { type: "retry-transport" };
	if (!claimed.data) return resolveUnclaimedDelivery(context, props.jobId);

	const job = claimed.data;
	const definition = getRegisteredJob(context.config, {
		key: job.job_key,
		version: job.job_version,
	});
	if (!definition) {
		return handleFailure(context, job, {
			message: context.translate.english(
				copy("server:core.jobs.definition.missing", {
					data: { definition: `${job.job_key}@${job.job_version}` },
				}),
			),
			stack: null,
			permanent: true,
		});
	}

	const runtime = getJobDefinitionRuntime(definition);
	const abortController = new AbortController();
	const execution: JobExecution = {
		jobId: job.job_id,
		attempt: job.attempts,
		maxAttempts: job.max_attempts,
		trigger: resolveTrigger(job),
		signal: abortController.signal,
	};
	const stopHeartbeat = runtime.transaction
		? undefined
		: startLeaseHeartbeat(context, job, abortController);
	try {
		const result = runtime.transaction
			? await executeTransactionalJob(context, job, runtime, execution)
			: await runtime.execute(context, job.payload, execution);
		if (result.type === "retry-transport") return result;
		if (result.type === "lease-lost") return finishCancellation(context, job);
		if (result.type === "success") {
			if (!runtime.transaction) return completeJob(context, job);
			await resolveFailure(context, job);
			return { type: "completed" };
		}

		return handleFailure(context, job, {
			message: toErrorMessage(context, result.error),
			stack: toErrorStack(result.error),
			error: result.error,
			permanent: result.type === "invalid-payload",
		});
	} catch (error) {
		logger.error({
			error,
			event: "jobs.execution.failed",
			message: "A job handler threw an error",
			scope: constants.logScopes.jobs,
			data: { jobId: job.job_id, jobKey: job.job_key },
		});

		return handleFailure(context, job, {
			message: toErrorMessage(context, error),
			stack: toErrorStack(error),
			permanent: false,
		});
	} finally {
		stopHeartbeat?.();
	}
};
