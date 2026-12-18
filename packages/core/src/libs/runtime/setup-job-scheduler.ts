import constants from "../../constants/constants.js";
import getEarliestTime from "../../utils/helpers/get-earliest-time.js";
import handleServiceResult from "../../utils/services/handle-service-result.js";
import type { ServiceContext, ServiceFn } from "../../utils/services/types.js";
import { copy } from "../i18n/index.js";
import { getNextMaintenanceAt, maintainJobQueue } from "../jobs/maintenance.js";
import runJobScheduler from "../jobs/scheduler/index.js";
import { getNextScheduleRunAt } from "../jobs/scheduler/next-run-at.js";
import { ignoreSchedulerWrites } from "../jobs/scheduler/wake.js";
import logger from "../logger/index.js";

/**
 * Gives the tick the default locale and drops write tracking, so the tick's own writes, and those
 * of jobs it runs in process, don't wake a runtime scheduler that reads the next run time after it.
 */
const createSchedulerContext = (context: ServiceContext): ServiceContext => {
	const locale = context.config.translations.defaultLocale;

	return {
		...context,
		db: ignoreSchedulerWrites(context.db),
		translate: context.translate.forLocale(locale),
		request: { ...context.request, locale },
	};
};

const runScheduler: ServiceFn<
	[options?: { scheduledAt?: Date }],
	undefined
> = async (context, options = {}) => {
	//* Content deployments leave jobs to the primary deployment.
	if (context.config.role === "content") {
		return { error: undefined, data: undefined };
	}

	const schedulerContext = createSchedulerContext(context);

	logger.info({
		message: "Running the job scheduler",
		scope: constants.logScopes.scheduler,
	});

	const maintenance = await handleServiceResult(
		maintainJobQueue(schedulerContext),
		{
			logError: true,
			defaultError: { message: copy("server:core.jobs.maintenance.failed") },
		},
	);
	const schedules = await handleServiceResult(
		runJobScheduler(schedulerContext, options.scheduledAt ?? new Date()),
		{
			logError: true,
			defaultError: { message: copy("server:core.jobs.scheduler.failed") },
		},
	);

	if (maintenance.error || schedules.error) {
		logger.error({
			message: "The job scheduler tick did not complete",
			scope: constants.logScopes.scheduler,
			data: {
				maintenance: maintenance.error
					? schedulerContext.translate.english(maintenance.error.message)
					: null,
				schedules: schedules.error
					? schedulerContext.translate.english(schedules.error.message)
					: null,
			},
		});
	}

	return {
		error: schedules.error ?? maintenance.error,
		data: undefined,
	};
};

/**
 * Returns when the scheduler next has timed work after a tick, as an ISO string, or `null` when it
 * knows of none: the earliest unpaused schedule occurrence, following `nextWorkAt` hints, and the
 * earliest time a queued or running job needs maintenance. A past time means work is due now.
 */
const getNextRunAt: ServiceFn<
	[options?: { scheduledAt?: Date }],
	string | null
> = async (context, options = {}) => {
	//* Content deployments leave jobs to the primary deployment.
	if (context.config.role === "content") {
		return { error: undefined, data: null };
	}

	const schedulerContext = createSchedulerContext(context);

	const schedules = await getNextScheduleRunAt(
		schedulerContext,
		options.scheduledAt ?? new Date(),
	);
	if (schedules.error) return schedules;

	const maintenance = await getNextMaintenanceAt(schedulerContext);
	if (maintenance.error) return maintenance;

	const nextRunAt = getEarliestTime([
		{ at: schedules.data },
		{ at: maintenance.data },
	]);

	return { error: undefined, data: nextRunAt?.toISOString() ?? null };
};

/**
 * Exposes the one infrastructure timer required by Lucid. Runtime adapters own provisioning and
 * call `run` on `schedule`; core evaluates the schedules registered on jobs. A runtime that sleeps
 * between ticks instead calls `getNextRunAt` after each `run`, with the same tick time, and wakes
 * then, or sooner through `AdapterRuntimeContext.scheduler` when a write may have added work.
 */
const setupJobScheduler = () => ({
	schedule: constants.jobSchedulerCron,
	run: runScheduler,
	getNextRunAt,
});

export default setupJobScheduler;
