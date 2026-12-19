import constants from "../../../constants/constants.js";
import type { ServiceContext } from "../../../utils/services/types.js";
import logger from "../../logger/index.js";
import createToolkit from "../../toolkit/create-toolkit.js";
import { getNextScheduleOccurrence } from "./occurrences.js";
import type { RegisteredJobSchedule } from "./registered-schedules.js";

/**
 * Returns when a schedule next wants a tick after `after`: its next occurrence, or the first
 * occurrence at or after the time its `nextWorkAt` hint gives when that is later. `null` means the
 * hint asks for no wake. A hint that throws falls back to the next occurrence.
 */
const getScheduleWakeAt = async (
	context: ServiceContext,
	props: { binding: RegisteredJobSchedule; after: Date },
): Promise<Date | null> => {
	const { schedule } = props.binding;
	const next = getNextScheduleOccurrence(schedule, props.after);
	if (!schedule.nextWorkAt) return next;

	try {
		const workAt = await schedule.nextWorkAt({
			context,
			toolkit: createToolkit(context),
			after: props.after.toISOString(),
		});
		if (workAt === null) return null;
		if (Number.isNaN(workAt.getTime())) {
			throw new Error("The hint returned an invalid date.");
		}
		if (workAt.getTime() <= next.getTime()) return next;

		// oxlint-disable-next-line lucid/comments -- croner looks strictly after its reference
		// occurrences fall on whole minutes and croner looks strictly after its reference
		return getNextScheduleOccurrence(schedule, new Date(workAt.getTime() - 1));
	} catch (error) {
		logger.warn({
			message: `The ${props.binding.key} schedule's next work hint threw, so it wakes for its next occurrence`,
			scope: constants.logScopes.scheduler,
			data: {
				after: props.after.toISOString(),
				reason: error instanceof Error ? error.message : String(error),
			},
		});
		return next;
	}
};

export default getScheduleWakeAt;
