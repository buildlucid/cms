import constants from "../../constants/constants.js";
import handleServiceResult from "../../utils/services/handle-service-result.js";
import type { ServiceFn } from "../../utils/services/types.js";
import { copy } from "../i18n/index.js";
import { maintainJobQueue } from "../jobs/maintenance.js";
import runJobScheduler from "../jobs/scheduler/index.js";
import logger from "../logger/index.js";

const runScheduler: ServiceFn<
	[options?: { scheduledAt?: Date }],
	undefined
> = async (context, options = {}) => {
	//* Content deployments leave jobs to the primary deployment.
	if (context.config.role === "content") {
		return { error: undefined, data: undefined };
	}

	const locale = context.config.translations.defaultLocale;
	const schedulerContext = {
		...context,
		translate: context.translate.forLocale(locale),
		request: { ...context.request, locale },
	};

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
 * Exposes the one infrastructure timer required by Lucid. Runtime adapters own
 * provisioning and call `run`; core evaluates the schedules registered on jobs.
 */
const setupJobScheduler = () => ({
	schedule: constants.jobSchedulerCron,
	run: runScheduler,
});

export default setupJobScheduler;
