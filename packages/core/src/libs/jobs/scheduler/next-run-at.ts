import getEarliestTime, {
	type DueTime,
} from "../../../utils/helpers/get-earliest-time.js";
import type { ServiceFn } from "../../../utils/services/types.js";
import getScheduleWakeAt from "./get-schedule-wake-at.js";
import {
	getRegisteredJobSchedules,
	getScheduleOverrides,
} from "./registered-schedules.js";

/**
 * Returns the earliest time an unpaused schedule wants a tick after `after`, following each
 * schedule's `nextWorkAt` hint, or `null` when none does.
 */
export const getNextScheduleRunAt: ServiceFn<
	[after: Date],
	Date | null
> = async (context, after) => {
	const overrides = await getScheduleOverrides(context);
	if (overrides.error) return overrides;

	const pausedScheduleKeys = new Set(
		overrides.data.map((override) => override.scheduleKey),
	);
	const times: DueTime[] = [];

	for (const binding of getRegisteredJobSchedules(context)) {
		if (pausedScheduleKeys.has(binding.key)) continue;

		times.push({ at: await getScheduleWakeAt(context, { binding, after }) });
	}

	return { error: undefined, data: getEarliestTime(times) };
};
