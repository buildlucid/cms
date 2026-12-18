import formatter from "../../libs/formatters/index.js";

/** A time work counts from, such as a stored column, and how long after it the work falls due. */
export type DueTime = {
	at: Date | string | null | undefined;
	delayMs?: number;
};

/**
 * Returns the earliest of several due times, or `null` when none is set. Times that are missing or
 * can't be read are skipped. Used by schedules' `nextWorkAt` hints and the scheduler's next run.
 */
const getEarliestTime = (times: DueTime[]): Date | null => {
	let earliest: number | null = null;

	for (const time of times) {
		if (!time.at) continue;

		const dueAt =
			Date.parse(formatter.formatDate(time.at)) + (time.delayMs ?? 0);
		if (Number.isNaN(dueAt)) continue;
		if (earliest === null || dueAt < earliest) earliest = dueAt;
	}

	return earliest === null ? null : new Date(earliest);
};

export default getEarliestTime;
